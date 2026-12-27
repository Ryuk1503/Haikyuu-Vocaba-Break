import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
const CARDS_PATH = path.join(PROJECT_ROOT, 'desktop-web', 'assets', 'vobaca-en', 'cards.json');

// Vietnamese titles for all Event cards (proper person names stay authentic; all English quotes/calls translated)
const EVENT_NAMES_VI = {
  'GOOD LUCK.': 'CHÚC MAY MẮN.',
  'WE FIGHT TO THE LAST, RIGHT?': 'CHÚNG TA CHIẾN ĐẤU TỚI CÙNG, ĐÚNG KHÔNG?',
  'FOUR SET': 'CHUYỀN SỐ 4 (FOUR SET)',
  'I AM UNDER NO ILLUSIONS THAT I COULD EVER BEAT YOU ON MY OWN.': 'TÔI KHÔNG ẢO TƯỞNG RẰNG MÌNH CÓ THỂ TỰ THẮNG ANH ĐÂU.',
  "THAT'S THE IMPORTANCE... OF STAYING CONNECTED AS A TEAM.": 'ĐÓ CHÍNH LÀ Ý NGHĨA CỦA VIỆC... KẾT NỐI THÀNH MỘT ĐỘI.',
  'FIRST TEMPO... SYNCHRO ATTACK!': 'NHỊP ĐẦU TIÊN... TẤN CÔNG ĐỒNG BỘ!',
  'A FULL APPROACH... IS WHAT GIVES SHOYO HIS WINGS.': 'CHẠY ĐÀ ĐẦY ĐỦ... MỚI LÀ ĐÔI CÁNH CỦA SHOYO.',
  '...BUT WHEN THE CONDUCTOR IS DIFFERENT...THE WHOLE "SOUND" CHANGES.': '...NHƯNG KHI NHẠC TRƯỞNG THAY ĐỔI... CẢ "BẢN NHẠC" CŨNG ĐỔI KHÁC.',
  'SO DID I.☆': 'TÔI CŨNG VẬY.☆',
  'YOU ARE A VERY GOOD TEAM. REMEMBER THAT.': 'CÁC CẬU LÀ MỘT ĐỘI RẤT TUYỆT. HÃY NHỚ LẤY ĐIỀU ĐÓ.',
  "THAT MOMENT.　IT'S ABOUT WHETHER YOU HAVE IT...OR YOU DON'T.": 'KHOẢNH KHẮC ĐÓ. CHỈ LÀ CẬU CÓ NÓ... HAY KHÔNG MÀ THÔI.',
  "...YOU GUYS DON'T HAVE A MONOPOLY ON WORKING TOGETHER!": '...ĐÂU PHẢI CHỈ MÌNH CÁC CẬU MỚI BIẾT PHỐI HỢP ĐỒNG ĐỘI!',
  'THIS YEAR IS SHAPING UP TO BE AN INTERESTING ONE.': 'NĂM NAY CÓ VẺ SẼ THÚ VỊ LẮM ĐÂY.',
  'IT MATTERS NOT WHO IT IS-- WE ACCEPT ALL CHALLENGERS.': 'DÙ LÀ AI ĐI NỮA - CHÚNG TÔI CHẤP NHẬN MỌI KẺ THÁCH ĐẤU.',
  'ULTRA-SHARP CUT SHOT!': 'CÚ ĐẬP CẮT CỰC GẮT!',
  "I'LL SAVE YOU!": 'TỚ SẼ CỨU BÓNG!',
  'THE INARIZAKI CHEERING SQUAD': 'ĐỘI CỔ VŨ INARIZAKI',
  'PERFECTO!': 'HOÀN HẢO! (PERFECTO!)',
  'TWINS\' QUICK MINUS TEMPO "REVERSE"!!': 'ĐÒN NHANH NHỊP ÂM SONG SINH "ĐẢO CHIỀU"!!',
  "...SHOWIN' OFF TO EVERYBODY HOW AMAZING ALL MY TEAMMATES ARE.": '...KHOE CHO MỌI NGƯỜI THẤY ĐỒNG ĐỘI CỦA TÔI TUYỆT VỜI THẾ NÀO.',
  'THE STRONGEST FORM OF DEFENCE AND AT THE SAME TIME THE FASTEST FORM OF OFFENSE. THAT IS BLOCKING.': 'PHÒNG THỦ MẠNH NHẤT ĐỒNG THỜI LÀ TẤN CÔNG NHANH NHẤT. ĐÓ CHÍNH LÀ CHẶN BÓNG.',
  "NEXT YEAR THE IRON WALL WILL RISE AGAIN AND THIS TIME, IT WON'T CRUMBLE": 'NĂM SAU BỨC TƯỜNG SẮT SẼ LẠI ĐỨNG DẬY, VÀ LẦN NÀY SẼ KHÔNG SỤP ĐỔ',
  'BUNCH READ BLOCK': 'CHẶN ĐỌC BÓNG TẬP TRUNG',
  'I NEED TO OPEN UP A PATH FOR OUR HITTERS!': 'TÔI PHẢI MỞ ĐƯỜNG CHO CÁC TAY ĐẬP CỦA CHÚNG TA!',
  "HE'S TOO DAMN COOL!!": 'ANH ẤY NGẦU QUÁ ĐI MẤT!!',
  'I LEAVE THE TEAM TO YOU': 'TÔI GIAO ĐỘI LẠI CHO CẬU',
  'VOLLEYBALL IS A SPORT…WHERE YOU ALWAYS LOOK UP!!': 'BÓNG CHUYỀN LÀ MÔN THỂ THAO... MÀ BẠN LUÔN PHẢI NGƯỚC LÊN!!',
  'SLIDE ATTACK': 'ĐÁNH CHẠY MỘT CHÂN (SLIDE ATTACK)',
  "I TOLD YOU, YOU WANNA PUT 'EM FORWARD… MR. JUSTIN KLUBB.": 'ANH ĐÃ BẢO PHẢI ĐƯA TAY VỀ PHÍA TRƯỚC RỒI MÀ... NGÀI CHẶN BÓNG Ạ.',
  "THEN YOU JUST BEAT THEM OVER THE HEAD WITH A REGULAR ATTACK.　THAT'S THE ONLY WAY.": 'THÌ CỨ ĐÈ BẸP HỌ BẰNG CÚ ĐẬP BÌNH THƯỜNG THÔI. CHỈ CÓ CÁCH ĐÓ.',
  "THEY'RE ONE OF THE TOP FAVORITES TO WIN THE WHOLE THING": 'HỌ LÀ MỘT TRONG NHỮNG ỨNG CỬ VIÊN HÀNG ĐẦU CHO CHỨC VÔ ĐỊCH',
  'WHAT MATTERS IS THIS -- WHAT ARE WE GONNA DO TODAY?': 'ĐIỀU QUAN TRỌNG LÀ - HÔM NAY CHÚNG TA SẼ LÀM GÌ?',
  "THEY'LL BE ONE MONSTER…AND ANOTHER MONSTER.": 'CHÚNG SẼ LÀ MỘT CON QUÁI VẬT... VÀ MỘT CON QUÁI VẬT NỮA.',
  'THINK ABOUT IT… STARTING LIBERO FOR NEKOMA, "THE KING OF DEFENSE"? THERE\'S NO BIGGER HONOR THAN THAT!': 'NGHĨ MÀ XEM... LIBERO CHÍNH THỨC CỦA NEKOMA, "VUA PHÒNG THỦ"? CÒN VINH DỰ NÀO LỚN HƠN CHỨ!',
  'THAT MEANS EVERYBODY IS WATCHING YOU.': 'ĐIỀU ĐÓ CÓ NGHĨA LÀ MỌI NGƯỜI ĐỀU ĐANG DÕI THEO ANH ĐẤY.',
  'TADASHI!!': 'TADASHI!!',
  'JUST DO IT LIKE USUAL. LET ME FIGHT MY OWN BATTLES.': 'CỨ LÀM NHƯ MỌI KHI ĐI. ĐỂ TÔI TỰ CHIẾN ĐẤU TRẬN CỦA MÌNH.',
  'HOW\'S THAT LINE GO AGAIN? "IF YOU WANNA BEAT WAKATOSHI-KUN, GOTTA GO THROUGH ME FIRST." N\'KAY?': 'CÂU ĐÓ NÓI SAO NHỈ? "MUỐN THẮNG WAKATOSHI-KUN THÌ BƯỚC QUA XÁC TÔI TRƯỚC ĐÃ." NHÉ?',
};

const cards = JSON.parse(fs.readFileSync(CARDS_PATH, 'utf8'));

let translatedEvents = 0;
let personEvents = 0;
let untranslatedQuotes = [];

for (const c of cards) {
  if (c.type !== 'event') continue;
  if (EVENT_NAMES_VI[c.name]) {
    c.nameVi = EVENT_NAMES_VI[c.name];
    translatedEvents++;
  } else {
    // Check if it's an all-caps quote we missed
    if (c.name === c.name.toUpperCase() && c.name.length > 3) {
      untranslatedQuotes.push(c.name);
    }
    c.nameVi = c.name;
    personEvents++;
  }
}

fs.writeFileSync(CARDS_PATH, JSON.stringify(cards, null, 2), 'utf8');
console.log(`Updated Event nameVi -> Quote/Technique events translated: ${translatedEvents}, Coach/Manager proper names kept: ${personEvents}, Missed quotes: ${untranslatedQuotes.length}`);
if (untranslatedQuotes.length > 0) console.log('Missed:', untranslatedQuotes);
