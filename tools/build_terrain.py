"""Builds src/terrain-data.js from the painted maps in assets/maps/NN.webp.

Each map becomes a 64x35 grid over the 1280x690 battlefield (one cell = 20 x 19.7 px):
  0 open ground, 1 water (crossable only by a bridge), 2 rough ground (forest, rock,
  swamp: slower), 3 cliff (never crossable).
Water and rough ground come from colour; cliffs come from the polygons in CLIFFS.
It also places the two bases and the twelve resource sites on open ground, in the
same order as the classic map's nodes (see applyBattleMap in src/game.js).
Usage: python3 tools/build_terrain.py [--preview DIR]
"""
import json, sys, pathlib
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

ROOT = pathlib.Path(__file__).resolve().parent.parent
W, H, WIDTH, HEIGHT = 64, 35, 1280, 690
CW, CH = WIDTH / W, HEIGHT / H
TITLES = ['الأرض بين النهرين', 'أصابع الدلتا', 'عين النخيل', 'ممرّ الجبل', 'خليج الهلال',
          'الجزر البركانية', 'سهل الغابة', 'مدرّجات الوادي', 'ضفتا البحيرة', 'أرض المستنقعات']
# Mountain ridges that colour alone misses, in battlefield coordinates.
CLIFFS = {4: [[(0, 40), (240, 0), (460, 20), (520, 120), (440, 240), (320, 340), (200, 380), (0, 300)],
              [(660, 660), (760, 520), (940, 340), (1120, 160), (1220, 140), (1280, 170), (1280, 500), (1120, 600), (960, 690), (700, 690)]]}

def classify(i):
    im = Image.open(ROOT / f'assets/maps/{i:02d}.webp').convert('RGB').resize((WIDTH, HEIGHT), Image.LANCZOS)
    a = np.asarray(im).astype(float) / 255
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    mx = a.max(-1); mn = a.min(-1); sat = (mx - mn) / (mx + 1e-6)
    water = (b - r > 0.015) & (g - r > -0.06) & (sat > 0.08)
    water = ndimage.binary_closing(water, structure=np.ones((7, 7)))
    water = ndimage.binary_opening(water, structure=np.ones((3, 3)))
    rough = (((sat < 0.24) & (mx > 0.42)) | ((g > r) & (g >= b) & (mx < 0.33))) & ~water
    if i == 10:  # swamp channels are shallow: slow, not open water
        rough = rough | water | ((g - r > 0.03) & (b - r > -0.03) & (sat > 0.1))
        water = np.zeros_like(water)
    cliff = Image.new('L', (WIDTH, HEIGHT), 0)
    for poly in CLIFFS.get(i, []):
        ImageDraw.Draw(cliff).polygon(poly, fill=255)
    return im, water, rough, np.asarray(cliff) > 0

def grid_for(i):
    im, water, rough, cliff = classify(i)
    grid = np.zeros((H, W), dtype=int)
    for y in range(H):
        for x in range(W):
            ys = slice(int(y * CH), int((y + 1) * CH)); xs = slice(int(x * CW), int((x + 1) * CW))
            if cliff[ys, xs].mean() > .5: grid[y, x] = 3
            elif water[ys, xs].mean() > .4: grid[y, x] = 1
            elif rough[ys, xs].mean() > .5: grid[y, x] = 2
    for v in (1, 2):  # specks of fewer than 3 cells are noise
        lab, n = ndimage.label(grid == v)
        for k in range(1, n + 1):
            if (lab == k).sum() < 3: grid[lab == k] = 0
    return im, grid

def open_cells(grid):
    return (grid == 0)

def clearance(grid, x, y, r):
    """Share of open ground within r cells of (x, y); 0 if any water or cliff is that close."""
    y0, y1, x0, x1 = max(0, y - r), min(H, y + r + 1), max(0, x - r), min(W, x + r + 1)
    block = grid[y0:y1, x0:x1]
    if ((block == 1) | (block == 3)).any() or block.size < (2 * r + 1) ** 2: return 0
    return (block == 0).mean()

def centre(x, y):
    return [round((x + .5) * CW), round((y + .5) * CH)]

# Bases placed by hand where the automatic search picks a poor spot (bay and islands).
BASE_FIXED = {5: ((560, 400), (1180, 330)), 6: ((250, 150), (980, 140))}

def place_base(grid, tx, ty, away=None):
    best = None
    for r, share in ((6, .8), (5, .8), (4, .8), (3, .8), (3, .6), (2, .6)):
        for y in range(H):
            for x in range(W):
                if clearance(grid, x, y, r) < share: continue
                if away and ((x * CW - away[0]) ** 2 + (y * CH - away[1]) ** 2) ** .5 < 600: continue
                d = (x * CW - tx) ** 2 + (y * CH - ty) ** 2
                if best is None or d < best[0]: best = (d, x, y)
        if best: return best[1], best[2]
    raise SystemExit('no base site')

def place_sites(grid, taken, base, wanted, ring, land=None):
    """Open cells ring[0]..ring[1] px from the base, on the base's own land, far from everything already placed."""
    out = []
    bx, by = base
    for _ in range(wanted):
        best = None
        for y in range(1, H - 1):
            for x in range(1, W - 1):
                if clearance(grid, x, y, 1) < .7: continue
                if land is not None and not land[y, x]: continue
                px, py = centre(x, y)
                d = ((px - bx) ** 2 + (py - by) ** 2) ** .5
                if not ring[0] <= d <= ring[1]: continue
                gap = min([((px - ox) ** 2 + (py - oy) ** 2) ** .5 for ox, oy in taken + out] or [999])
                if gap < 70: continue
                score = gap - abs(d - (ring[0] + ring[1]) / 2) * .6
                if best is None or score > best[0]: best = (score, [px, py])
        if best is None: raise SystemExit('no resource site')
        out.append(best[1])
    return out

def layout(grid, i):
    if i in BASE_FIXED:
        (px_, py_), (ex_, ey_) = BASE_FIXED[i]
        pc = (int(px_ // CW), int(py_ // CH)); ec = (int(ex_ // CW), int(ey_ // CH))
    else:
        pc = place_base(grid, 230, 330)
        ec = place_base(grid, 1050, 360, away=centre(*pc))
    p = centre(*pc); e = centre(*ec)
    lab, _ = ndimage.label((grid == 0) | (grid == 2))
    taken = [p, e]
    mine = place_sites(grid, taken, p, 6, (100, 260), lab == lab[pc[1], pc[0]]); taken += mine
    theirs = place_sites(grid, taken, e, 6, (100, 260), lab == lab[ec[1], ec[0]]); taken += theirs
    mid = place_sites(grid, taken, [(p[0] + e[0]) // 2, (p[1] + e[1]) // 2], 1, (0, 160))
    # Same order and kinds as the classic nodes list in game.js.
    nodes = [mine[0] + ['wood'], mine[1] + ['food'], mine[2] + ['gold'], mine[3] + ['iron'],
             theirs[0] + ['wood'], theirs[1] + ['food'], theirs[2] + ['gold'], theirs[3] + ['iron'],
             mine[4] + ['food'], mid[0] + ['gold'], mine[5] + ['food', 'hunt'], theirs[4] + ['food', 'hunt']]
    return {'player': p, 'enemy': e, 'nodes': nodes}

def main():
    preview = sys.argv[sys.argv.index('--preview') + 1] if '--preview' in sys.argv else None
    maps = []
    for i in range(1, 11):
        im, grid = grid_for(i)
        maps.append({'id': f'{i:02d}', 'title': TITLES[i - 1], 'image': f'assets/maps/{i:02d}.webp',
                     **layout(grid, i), 'grid': [''.join(map(str, row)) for row in grid]})
        if preview:
            ov = im.copy(); d = ImageDraw.Draw(ov, 'RGBA')
            colours = {1: (255, 0, 40, 120), 2: (255, 230, 0, 90), 3: (120, 0, 160, 140)}
            for y in range(H):
                for x in range(W):
                    if grid[y, x]: d.rectangle([x * CW, y * CH, (x + 1) * CW - 1, (y + 1) * CH - 1], fill=colours[grid[y, x]])
            for (x, y), c in ((maps[-1]['player'], (40, 140, 255)), (maps[-1]['enemy'], (255, 60, 40))):
                d.ellipse([x - 14, y - 14, x + 14, y + 14], outline=c + (255,), width=4)
            for x, y, kind, *_ in maps[-1]['nodes']:
                d.rectangle([x - 6, y - 6, x + 6, y + 6], fill={'wood': (120, 70, 20), 'food': (240, 200, 40), 'gold': (255, 230, 0), 'iron': (180, 180, 190)}[kind] + (255,), outline=(0, 0, 0, 255))
            ov.save(f'{preview}/terrain-{i:02d}.jpg', quality=80)
    out = ROOT / 'src/terrain-data.js'
    data = json.dumps({'width': W, 'height': H, 'maps': maps}, ensure_ascii=False, separators=(',', ':'))
    out.write_text('// Generated by tools/build_terrain.py. Do not edit by hand.\nconst terrainData=' + data + ';\n', encoding='utf-8')
    print('wrote', out)

if __name__ == '__main__':
    main()
