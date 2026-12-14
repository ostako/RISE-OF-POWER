# تشغيل اللعبة على VPS بنظام Ubuntu أو Debian مع Nginx

الحساب المقترح للعبة risegame. نفّذ الإعداد التالي من جلسة الإدارة المصرّح بها على السيرفر المختار. ضع المفتاح العام الخاص بدخول المشغّل في ملف متاح على السيرفر. اختر مساره الفعلي قبل التنفيذ.

    sudo adduser --disabled-password --gecos "" risegame
    sudo install -d -m 700 -o risegame -g risegame /home/risegame/.ssh
    sudo install -m 600 -o risegame -g risegame /path/to/operator.pub /home/risegame/.ssh/authorized_keys
    sudo install -d -m 755 -o risegame -g risegame /srv/rise-of-power

أمر adduser مخصص لأول إعداد. للمستودع الخاص، أنشئ مفتاح نشر مستقلًا داخل حساب risegame وأضف الجزء العام إلى Deploy keys في مستودع اللعبة بصلاحية القراءة. تحقق من بصمة خادم GitHub عند أول اتصال SSH. اسم المستودع أدناه مقترح.

    ssh-keygen -t ed25519 -f ~/.ssh/id_ed25519 -C rise-of-power-deploy
    git clone --branch main git@github.com:ostako/Rise-of-Power.git ~/source
    cd ~/source
    sh deploy/publish.sh

للتحديث بعد نجاح اختبارات GitHub:

    cd ~/source
    git pull --ff-only origin main
    sh deploy/publish.sh

ضع هذا المقطع في إعداد موقع مستقل بعد استبدال الاسم بدومين اللعبة الفعلي وربطه بالسيرفر. افحص الإعداد بـ nginx -t قبل إعادة التحميل. يختار المسؤول إعداد HTTPS المناسب للدومين.

    server {
        listen 80;
        server_name game.example.com;
        root /srv/rise-of-power/current;
        index index.html;
        location / { try_files $uri $uri/ =404; }
    }

يتحوّل current إلى إصدار كامل عند كل نشر. للتحقق، افتح رابط الموقع واضغط «ابدأ الحكاية» وتأكد من تحميل src/game.js وsrc/game.css بنجاح.

## التحديث اليومي التلقائي

`deploy/auto-update.sh` بيسحب آخر نسخة من main، وبيتأكد إن كل فحوصات GitHub عدّت عليها، وبعدها ينشرها ويسيب آخر 5 نسخ بس. لو الفحوصات مانجحتش، مش بينشر حاجة، وبيسجّل السبب. بيتسطّب مرة واحدة من كونسول هوستنجر، كـroot:

    (crontab -u risegame -l 2>/dev/null | grep -v auto-update.sh; echo '0 2 * * * sh /home/risegame/source/deploy/auto-update.sh >> /home/risegame/auto-update.log 2>&1') | crontab -u risegame -

الساعة 02:00 UTC هي 4 الفجر بتوقيت القاهرة في الشتا. ولو عايز تعرف آخر نتيجة:

    tail -5 /home/risegame/auto-update.log
