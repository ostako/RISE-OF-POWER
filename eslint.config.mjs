// Lint the game sources the way the browser loads them: plain scripts sharing globals.
import globals from "globals";
const rules={"no-undef":"error","no-unused-vars":["warn",{args:"none"}],"no-dupe-keys":"error","no-unreachable":"error","no-redeclare":"error",
  "no-self-assign":"error","no-dupe-else-if":"error","no-duplicate-case":"error"};
export default [
  {ignores:["src/terrain-data.js"]},
  {files:["src/**/*.js"],languageOptions:{ecmaVersion:2024,sourceType:"script",globals:{...globals.browser}},rules},
  {files:["src/game.js"],languageOptions:{globals:{terrainData:"readonly",gameAudio:"readonly"}}}
];
