import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
const CARDS_PATH = path.join(PROJECT_ROOT, 'desktop-web', 'assets', 'vobaca-en', 'cards.json');
const DICT_PATH = path.join(__dirname, 'skills-vi.json');

// Exact 1-to-1 translations for all 179 unique English skills in Vobaca!! Break EN
const VI_BY_INDEX = [
  "[Ra sân][Khu Đập bóng]\nBạn có thể trả 3 Ý chí để dùng kỹ năng này. Nhân vật này nhận +4 điểm Đập. Trong lượt tiếp theo của đối thủ, họ không thể đưa nhân vật có điểm Đỡ gốc 6+ vào Khu Đỡ bóng.",
  "[Ra sân][Khu Đập bóng]\nBạn có thể dùng kỹ năng này nếu nhân vật này ra sân từ trên tay, bạn có 3- lá trên tay và nhân vật ở Khu Chuyền bóng là “Tobio Kageyama”. Nhân vật này nhận +2 điểm Đập. Trong lượt tiếp theo của đối thủ, họ chỉ được đưa 2- nhân vật vào Khu Chặn bóng.",
  "[Ra sân][Khu Chuyền bóng]\nBạn có thể trả 2 Ý chí để dùng kỹ năng này. Lật lá trên cùng bộ bài của bạn. Thêm tối đa 1 lá tên “Shoyo Hinata” hoặc “CHUYỀN SỐ 4 (FOUR SET)” từ lá vừa lật lên tay, rồi đặt lá còn lại xuống đáy bộ bài. Ngoài ra, trong lượt này, mỗi khi “Shoyo Hinata” của bạn ra sân, nhân vật đó nhận +2 điểm Đập.",
  "[Ra sân][Khu Chặn bóng]\nBạn có thể trả 2 Ý chí để thực hiện tất cả hiệu ứng sau:\n▶ Nếu trên sân bạn có nhân vật tên “Tadashi Yamaguchi”, nhân vật này nhận +2 điểm Chặn.\n▶ Trong lượt này, khi bạn chặn bóng thành công, kích hoạt [Chặn đứng (6)].",
  "[Ra sân][Khu Giao bóng]\nLật lá trên cùng bộ bài của bạn. Nếu đó là lá bài trường Karasuno, trong lượt tiếp theo của đối thủ, mỗi khi nhân vật vào Khu Chuyền bóng của họ, nhân vật đó bị −2 điểm Chuyền. Đặt lá vừa lật xuống đáy bộ bài.",
  "[Pha Đỡ bóng][Trên tay]\n〔Bỏ lá này từ trên tay〕: 1 nhân vật Karasuno của bạn nhận +2 điểm Đỡ.",
  "[Ra sân][Khu Chuyền bóng]\nBạn có thể trả 2 Ý chí để dùng kỹ năng này. Rút 1 lá. Nhân vật này nhận +1 điểm Chuyền.",
  "[Ra sân][Khu Đập bóng]\nNếu nhân vật ở Khu Chuyền bóng của bạn là vị trí “S” thuộc Karasuno, bạn có thể trả 4 Ý chí để dùng kỹ năng này. Nhân vật này nhận +2 điểm Đập.",
  "[Ra sân][Khu Chuyền bóng]\nBạn có thể trả 3 Ý chí để dùng kỹ năng này. Nhân vật này nhận +1 điểm Chuyền. Nếu tất cả nhân vật của bạn đều thuộc Nekoma, thêm tối đa 1 lá từ Khu Sự kiện lên tay.",
  "Khi một nhân vật có điểm Đập gốc bằng 3 vào Khu Đập bóng của bạn, nếu nhân vật này đang ở Khu Chuyền bóng, bạn có thể trả 2 Ý chí để dùng kỹ năng này. Chọn 1 lá Nekoma từ Ý chí ở Khu Đập bóng và đưa nhân vật đó vào Khu Đập bóng. Sau đó, nhân vật đó nhận +2 điểm Đập.",
  "[Ra sân][Khu Đập bóng]\nBạn có thể trả 3 Ý chí để dùng kỹ năng này. Nhân vật này nhận +3 điểm Đập. Thêm 2 lá Nekoma khác tên từ Ý chí ở một khu vực bất kỳ của bạn lên tay.",
  "Khi một nhân vật Nekoma khác “Morisuke Yaku” ra sân đè lên nhân vật này ở Khu Đỡ bóng, bạn có thể đưa lá này vào Khu bỏ bài để dùng kỹ năng này. Nhân vật đó nhận +2 điểm Đỡ.",
  "[Ra sân][Khu Đập bóng]\nBạn có thể trả 2 Ý chí để thực hiện tất cả hiệu ứng sau:\n▶ Nếu nhân vật này ra sân nhờ kỹ năng của “Kenma Kozume”, nhân vật này nhận +2 điểm Đập.\n▶ Trong lượt tiếp theo của đối thủ, mỗi khi nhân vật của họ vào Khu Chặn bóng ở vị trí Chắn giữa, nhân vật đó bị −3 điểm Chặn.",
  "Nếu nhân vật tên “Lev Haiba” ra sân đè lên nhân vật này ở Khu Đập bóng, bạn có thể bỏ 1 lá Nekoma trên tay để dùng kỹ năng này. Nhân vật đó nhận +1 điểm Đập.",
  "[Pha Đỡ bóng][Trên tay]\n〔Bỏ lá này từ trên tay〕: 1 nhân vật Nekoma của bạn nhận +2 điểm Đỡ.",
  "[Ra sân][Khu Giao bóng]\nTrong lượt tiếp theo của đối thủ, các nhân vật ở Khu Đỡ bóng và Khu Chuyền bóng của họ không thể sử dụng kỹ năng.",
  "[Ra sân][Khu Giao bóng][Khu Chuyền bóng]\nBạn có thể bỏ 1 lá Aoba Johsai từ trên tay để dùng kỹ năng này. Chọn 1 chỉ số của nhân vật này. Chỉ số đó nhận +1. Nếu đối thủ có 4+ lá trên tay, họ phải bỏ 1 lá.",
  "[Ra sân][Khu Giao bóng]\nBạn có thể trả 1 Ý chí để dùng kỹ năng này. Nếu lá Ý chí bạn trả là lá Aoba Johsai, đối thủ xáo toàn bộ bài trên tay vào bộ bài rồi rút lại 6 lá.",
  "[Ra sân][Khu Đập bóng]\nBạn có thể bỏ 1 lá Aoba Johsai từ trên tay để dùng kỹ năng này. Nhân vật này nhận +2 điểm Đập. Nếu đối thủ có 4- lá trên tay, trong lượt tiếp theo của họ, họ không thể thêm bài lên tay bằng kỹ năng.",
  "[Ra sân][Khu Chặn bóng]\nNếu điểm Tấn công của đối thủ là 8+, bạn có thể trả 1 Ý chí để dùng kỹ năng này. Kết thúc ngay Pha Chặn bóng và bắt đầu Pha Rút bài của bạn. Ngoài ra, trong lượt này, mỗi khi nhân vật Aoba Johsai của bạn vào Khu Đỡ bóng, nhân vật đó nhận +3 điểm Đỡ.",
  "[Ra sân][Khu Đỡ bóng]\nNếu điểm Tấn công của đối thủ là 6+, bạn có thể bỏ 1 lá Aoba Johsai để dùng kỹ năng này. Nhân vật này nhận +1 điểm Đỡ. Nếu toàn bộ nhân vật của bạn đều thuộc Aoba Johsai, rút 1 lá.",
  "[Ra sân][Khu Đập bóng]\nNếu toàn bộ nhân vật của bạn đều thuộc Aoba Johsai và đối thủ có 3- lá trên tay, bạn có thể trả 1 Ý chí để dùng kỹ năng này. Kích hoạt [Bỏ nhỏ (4)].",
  "[Ra sân][Khu Đập bóng]\nBạn có thể dùng kỹ năng này nếu nhân vật này ra sân từ trên tay, toàn bộ nhân vật của bạn đều thuộc Fukurodani và số lượng Ý chí ở Khu Đập bóng là số lẻ. Nhân vật này nhận +5 điểm Đập.",
  "[Ra sân][Khu Chuyền bóng]\nBạn có thể trả tổng cộng 4 Ý chí từ Khu Chuyền bóng và Khu Đập bóng để dùng kỹ năng này. Nhân vật này nhận +2 điểm Chuyền. Thêm tối đa 1 lá tên “Kotaro Bokuto” từ Khu bỏ bài lên tay.",
  "Khi một nhân vật Fukurodani ra sân đè lên nhân vật này ở Khu Đập bóng, bạn có thể bỏ 1 lá trên tay để dùng kỹ năng này. Nhân vật đó nhận +1 điểm Đập.",
  "[Ra sân][Khu Chặn bóng]\nNếu điểm Tấn công của đối thủ là 4+, bạn có thể bỏ lá trên cùng bộ bài vào Khu bỏ bài để dùng kỹ năng này. Nếu đó là lá Fukurodani, kích hoạt [Chạm tay chặn (3)].",
  "[Ra sân][Khu Chặn bóng]\nBạn có thể trả 3 Ý chí để dùng kỹ năng này. Nhân vật này nhận +5 điểm Chặn.",
  "[Ra sân][Khu Giao bóng][Khu Đập bóng]\nBạn có thể đưa 1 lá Sự kiện từ trên tay vào Khu Sự kiện để dùng kỹ năng này. Rút 1 lá. Chọn 1 chỉ số của nhân vật này. Chỉ số đó nhận +2.",
  "[Ra sân][Khu Chặn bóng]\nTrong lượt tiếp theo của đối thủ, mỗi khi họ thêm bài lên tay không phải bằng cách rút bài, bạn được rút 1 lá.",
  "[Ra sân][Khu Chặn bóng]\nBạn có thể dùng kỹ năng này nếu điểm Tấn công của đối thủ là 4+. Kích hoạt [Chạm tay chặn (2)].",
  "[Ra sân][Khu Đỡ bóng]\nNếu trong Khu Sự kiện của đối thủ có 5+ lá có thể chơi ở pha [Chuyền] hoặc [Đập], nhân vật này nhận +6 điểm Đỡ.",
  "[Ra sân][Khu Đập bóng]\nNếu toàn bộ nhân vật của bạn đều thuộc Kamomedai, hoặc bạn có 4+ nhân vật thuộc các trường khác nhau, bạn có thể trả 3 Ý chí để dùng kỹ năng này. Nhân vật này nhận +3 điểm Đập. Ngoài ra, đưa tối đa 2 lá từ Khu Sự kiện của đối thủ vào Khu bỏ bài. Nếu Khu Sự kiện của đối thủ còn 2- lá, nhân vật này nhận thêm +1 điểm Đập.",
  "[Ra sân][Khu Đập bóng]\nBạn có thể dùng kỹ năng này nếu bạn có 3- lá trên tay và có 4+ nhân vật thuộc các trường khác nhau. Nhân vật này nhận +2 điểm Đập và kích hoạt [Đập chạm tay ra ngoài (2)].",
  "Khi chơi lá này, xem tên lá bài là “Shoyo Hinata” hoặc “Kenma Kozume” thay cho “Hinata · Kozume”. (Tên đã chọn có hiệu lực đến hết lượt này. Lá này tính là 1 nhân vật khi đếm số nhân vật trên sân.)",
  "Khi chơi lá này, xem tên lá bài là “Kei Tsukishima” hoặc “Tetsuro Kuroo” thay cho “Tsukishima · Kuroo”. (Tên đã chọn có hiệu lực đến hết lượt này. Lá này tính là 1 nhân vật khi đếm số nhân vật trên sân.)",
  "[Đập]\nRút 1 lá. 1 nhân vật của bạn nhận +1 điểm Đập. Nếu trong Khu Sự kiện của đối thủ có 5+ lá có thể chơi ở pha [Rút bài] hoặc [Đỡ], nhân vật đó nhận thêm +2 điểm Đập.",
  "[Đỡ][Đập]\nChọn 1 chỉ số của một nhân vật Karasuno của bạn. Chỉ số đó nhận +1. Nếu đang trong Pha Đỡ bóng, rút 1 lá.",
  "[Rút bài]\nNếu bạn có 4- lá trên tay, thêm 2 lá Ý chí cùng trường từ một khu vực của bạn lên tay.",
  "[Đỡ]\n[1 lần/lượt] Nhân vật Karasuno ở Khu Đỡ bóng của bạn nhận +2 điểm Đỡ. Nếu nhân vật đó là “Yu Nishinoya”, rút 1 lá.",
  "[Đập]\nRút 2 lá rồi bỏ 1 lá trên tay. Nếu có 2- lá “CHUYỀN SỐ 4 (FOUR SET)” trong Khu Sự kiện của bạn, đưa 1 “Shoyo Hinata” từ Khu bỏ bài vào Khu Đập bóng. Nhân vật đó nhận +1 điểm Đập.",
  "[Chặn]\nRút 1 lá. 1 nhân vật Karasuno ở Khu Chặn bóng của bạn nhận +1 điểm Chặn. Nếu nhân vật đó là “Kei Tsukishima”, thêm tối đa 1 nhân vật tên “Tadashi Yamaguchi” từ Khu Giao bóng lên tay. Trong lượt tiếp theo của đối thủ, mỗi khi nhân vật vào Khu Đỡ bóng của họ, nhân vật đó bị −2 điểm Đỡ.",
  "[Đỡ]\nRút 1 lá. 1 nhân vật của bạn nhận +1 điểm Đỡ. Nếu trong Khu Sự kiện của đối thủ có 5+ lá có thể chơi ở pha [Chuyền] hoặc [Đập], nhân vật đó nhận thêm +2 điểm Đỡ.",
  "[Đập]\nRút 1 lá. 1 nhân vật Nekoma của bạn nhận +1 điểm Đập. Nếu toàn bộ nhân vật của bạn đều thuộc Nekoma, bạn có thể trả 3 Ý chí từ Khu Đỡ bóng để dùng hiệu ứng sau: Nhân vật đó nhận thêm +1 điểm Đập.",
  "[Đỡ]\nRút 1 lá. Chọn một trong các hiệu ứng sau:\n▶ 1 nhân vật Nekoma của bạn nhận +1 điểm Đỡ.\n▶ Nếu 1 nhân vật Nekoma của bạn có 5+ điểm Đỡ, đặt điểm Đỡ của nhân vật đó thành 7.",
  "[Đập]\nRút 1 lá. Nếu toàn bộ nhân vật của bạn đều thuộc Nekoma, bạn có thể trả tổng cộng 6 Ý chí trên sân để dùng hiệu ứng sau: 1 nhân vật của bạn nhận +3 điểm Đập.",
  "[Chuyền]\nBạn có thể dùng kỹ năng này nếu nhân vật ở Khu Chuyền bóng là “Kenma Kozume”. Rút 1 lá. Nhân vật ở Khu Chuyền bóng nhận +1 điểm Chuyền. Ngoài ra, trong lượt tiếp theo của đối thủ, họ không thể đưa nhân vật vị trí “MB” từ trên tay vào Khu Đập bóng.",
  "[Rút bài]\nRút 1 lá. Bạn có thể trả tổng cộng 8 Ý chí trên sân để dùng hiệu ứng sau: Trong lượt này, mỗi khi nhân vật Aoba Johsai của bạn ra sân, chọn 1 chỉ số của nhân vật đó. Chỉ số đó nhận +1.",
  "[Rút bài][Đỡ]\nThêm 1 lá Nhân vật Aoba Johsai từ Khu bỏ bài lên tay.",
  "[Giao][Chuyền]\nBạn có thể dùng kỹ năng này nếu nhân vật ở Khu Giao bóng hoặc Khu Chuyền bóng là “Toru Oikawa”. Rút 1 lá. 1 nhân vật tên “Toru Oikawa” của bạn nhận +1 điểm Chuyền. Ngoài ra, trong lượt tiếp theo của đối thủ, mỗi khi họ thêm bài lên tay không phải bằng cách rút bài, họ phải bỏ 1 lá.",
  "[Đỡ]\nRút tối đa 1 lá. 1 nhân vật Aoba Johsai của bạn nhận +1 điểm Đỡ. Sau đó, nếu bạn có 3- lá trên tay, nhân vật đó nhận thêm +1 điểm Đỡ.",
  "[Rút bài][Đỡ]\nXem 3 lá trên cùng bộ bài của bạn. Lật tối đa 1 lá Fukurodani trong số đó và thêm lên tay. Đặt các lá còn lại xuống đáy bộ bài theo thứ tự tùy ý.",
  "[Đập]\nRút 1 lá. 1 nhân vật Fukurodani của bạn nhận +1 điểm Đập. Nếu toàn bộ nhân vật của bạn đều thuộc Fukurodani, trong lượt tiếp theo của đối thủ, khi đối thủ tuyên bố Thua set (Lost), bạn được rút bài cho đến khi có 7 lá trên tay.",
  "[Đỡ]\nRút 1 lá. 1 nhân vật Fukurodani của bạn nhận +1 điểm Đỡ. Nếu nhân vật ở Khu Chặn bóng của bạn thuộc Fukurodani, bạn có thể đưa nhân vật đó từ Khu Chặn bóng vào Khu bỏ bài để dùng hiệu ứng sau: Giảm -1 điểm Tấn công từ cú Đập của đối thủ.",
  "[Đỡ]\n[1 lần/lượt] Rút 1 lá. Chọn 1 nhân vật của bạn. Nhân vật đó nhận +1 điểm Đỡ. Lật lá trên cùng bộ bài của bạn. Nếu trên sân bạn không có nhân vật nào cùng trường với lá vừa lật, nhân vật đã chọn nhận thêm +1 điểm Đỡ. Sau đó, đặt lá vừa lật xuống đáy bộ bài.",
  "[Giao][Chặn][Đập]\n[1 lần/lượt] Rút 1 lá. Lật lá trên cùng bộ bài của bạn. Nếu trên sân bạn không có nhân vật nào cùng trường với lá vừa lật, chọn 1 chỉ số của một nhân vật của bạn. Chỉ số đó nhận +1. Trong lượt tiếp theo của đối thủ, họ không thể chơi lá Sự kiện dùng ở pha [Chuyền] hoặc [Đập]. Đặt lá vừa lật xuống đáy bộ bài.",
  "[Ra sân][Khu Đỡ bóng]\nNếu tổng số lá Điểm số còn lại của cả hai người chơi là 1-, bạn có thể trả 3 Ý chí để dùng kỹ năng này. Nhân vật này nhận +6 điểm Đỡ. Sau đó, thêm tối đa 1 lá Nhân vật Karasuno từ Khu bỏ bài lên tay.",
  "[Ra sân][Khu Chuyền bóng]\nBạn có thể bỏ 1 lá trên tay và trả 2 Ý chí để dùng kỹ năng này. Nhân vật này nhận +2 điểm Chuyền. Thêm 1 “Ryunosuke Tanaka” từ Khu bỏ bài lên tay.",
  "[Ra sân][Khu Chặn bóng]\nNếu Khu Sự kiện của đối thủ có 2+ lá, bạn có thể đưa 1 lá Sự kiện từ trên tay vào Khu Sự kiện để dùng kỹ năng này. Rút 1 lá. Nhân vật này nhận +6 điểm Chặn.",
  "[Ra sân][Khu Giao bóng]\nNếu nhân vật này ra sân đè lên một nhân vật Karasuno, đối thủ có thể đưa 1 lá Sự kiện từ tay vào Khu Sự kiện của họ. Nếu họ không làm vậy, trong lượt tiếp theo của đối thủ, mỗi khi họ thêm bài lên tay, bạn được rút 1 lá.",
  "[Ra sân][Khu Đỡ bóng]\nNếu nhân vật này ra sân nhờ kỹ năng của “TỚ SẼ CỨU BÓNG!”, bạn có thể trả 2 Ý chí để dùng kỹ năng này. Nhân vật này nhận +2 điểm Đỡ. Thêm tối đa 1 “Hisashi Kinoshita” từ Khu bỏ bài lên tay.",
  "[Ra sân][Khu Đỡ bóng]\nNếu trong Khu Sự kiện của đối thủ có 3+ lá có thể chơi ở pha [Giao], rút 1 lá. Nhân vật này nhận +3 điểm Đỡ.",
  "Khi lá “CÚ ĐẬP CẮT CỰC GẮT!” của bạn được chơi, nếu nhân vật này đang ở Khu Đập bóng, bạn có thể trả 3 Ý chí để dùng kỹ năng này. Nhân vật này nhận +4 điểm Đập. Trong lượt tiếp theo của đối thủ, mỗi khi nhân vật vào Khu Đỡ bóng của họ, nhân vật đó bị -2 điểm Đỡ.",
  "Khi “Yu Nishinoya” vào Khu Đỡ bóng của bạn, nếu nhân vật này đang ở Khu Giao bóng, bạn có thể đưa nhân vật này vào Khu bỏ bài để dùng kỹ năng này. 1 nhân vật tên “Yu Nishinoya” của bạn nhận +1 điểm Đỡ.",
  "[Pha Chặn bóng][Pha Đỡ bóng][Trên tay]\n〔Bỏ lá này từ trên tay〕: Chọn 1 chỉ số của một nhân vật Karasuno của bạn. Chỉ số đó nhận +1.",
  "[Ra sân][Khu Đỡ bóng]\nNếu tổng số lá Điểm số còn lại của cả hai người chơi là 1-, bạn có thể trả 3 Ý chí để dùng kỹ năng này. Nhân vật này nhận +3 điểm Đỡ.",
  "[Ra sân][Khu Giao bóng]\nNếu bạn có 4+ lá Sự kiện Karasuno trong Khu Sự kiện, nhân vật này nhận +2 điểm Giao. Nếu có 6+ lá, nhận thêm +1 điểm Giao.",
  "[Ra sân][Khu Chuyền bóng]\nBạn có thể trả 3 Ý chí để dùng kỹ năng này. Rút 1 lá. Nhân vật này nhận +2 điểm Chuyền. Ngoài ra, nếu nhân vật này ra sân nhờ kỹ năng của “HOÀN HẢO! (PERFECTO!)”, trong lượt tiếp theo đối thủ không thể dùng kỹ năng [Chạm tay chặn (N)] hoặc kỹ năng [Pha Đỡ bóng][Trên tay].",
  "[Ra sân][Khu Chuyền bóng]\nBạn có thể trả 3 Ý chí để dùng kỹ năng này. Nếu có 6+ lá Nhân vật Inarizaki khác tên trong Khu bỏ bài của bạn, nhân vật này nhận +2 điểm Chuyền. Thêm tối đa 1 nhân vật Inarizaki vị trí WS hoặc MB từ Khu bỏ bài lên tay.",
  "[Ra sân][Khu Đập bóng]\nBạn có thể trả 3 Ý chí để dùng kỹ năng này. Nhân vật này nhận +3 điểm Đập. Nếu nhân vật này ra sân nhờ kỹ năng của “HOÀN HẢO! (PERFECTO!)”, nhân vật này nhận thêm +1 điểm Đập. Trong lượt tiếp theo của đối thủ, họ không thể đưa quá 2 nhân vật từ trên tay vào Khu Chặn bóng.",
  "[Ra sân][Khu Đập bóng]\nNếu bạn có 2- lá trên tay, nhân vật này nhận +2 điểm Đập.",
  "[Ra sân][Khu Đỡ bóng]\nBạn có thể bỏ 1 lá trên tay và trả 3 Ý chí để dùng kỹ năng này. Nhân vật này nhận +1 điểm Đỡ. Thêm tối đa 1 lá Inarizaki từ Khu Sự kiện lên tay.",
  "[Ra sân][Khu Đỡ bóng]\nBạn có thể trả 2 Ý chí để dùng kỹ năng này. Rút 1 lá, sau đó bỏ 1 lá từ trên tay.",
  "[Ra sân][Khu Đập bóng]\nBạn có thể dùng kỹ năng này nếu có 6+ lá Nhân vật Inarizaki khác tên trong Khu bỏ bài của bạn. Nhân vật này nhận +2 điểm Đập. Trong lượt tiếp theo của đối thủ, coi điểm Chặn của Chắn giữa đối thủ như không tồn tại.",
  "[Ra sân][Khu Đập bóng]\nBạn có thể trả 3 Ý chí để dùng kỹ năng này. Nếu có 6+ lá Nhân vật Inarizaki khác tên trong Khu bỏ bài của bạn, nhân vật này nhận +3 điểm Đập. Trong lượt tiếp theo của đối thủ, nhân vật ở Khu Đỡ bóng của họ không thể dùng kỹ năng.",
  "[Ra sân][Khu Giao bóng]\nBạn có thể trả 1 Ý chí để dùng kỹ năng này. Nếu lá bạn trả là “Heisuke Riseki”, nhân vật này nhận +6 điểm Giao, và trong lượt tiếp theo đối thủ không thể đưa nhân vật vị trí S vào Khu Chuyền bóng.",
  "[Pha Đỡ bóng][Trên tay]\n〔Bỏ lá này từ trên tay〕: 1 nhân vật Inarizaki của bạn nhận +2 điểm Đỡ.",
  "[Ra sân][Khu Chặn bóng]\nNếu bạn có 3 nhân vật Date Tech ở Khu Chặn bóng, bạn có thể trả 2 Ý chí để dùng kỹ năng này. Trong lượt này, khi bạn chặn bóng thành công, kích hoạt [Chặn đứng (7)].",
  "[Ra sân][Khu Chặn bóng]\nNếu nhân vật này được chơi từ tay vào vị trí Chắn biên, bạn có thể đặt nhân vật này xuống đáy bộ bài để dùng kỹ năng này. Đưa 1 “Takanobu Aone” từ Khu bỏ bài vào vị trí Chắn biên và đặt điểm Chặn của nhân vật đó thành 3.",
  "[Ra sân][Khu Chặn bóng]\nTrong lượt này, khi bạn chặn bóng thành công, kích hoạt [Chặn đứng (4)]. Nếu nhân vật này là Chắn biên, trong lượt tiếp theo của đối thủ, mỗi khi nhân vật vào Khu Đỡ bóng của họ, nhân vật đó bị −1 điểm Đỡ.",
  "[Ra sân][Khu Đập bóng]\nNếu nhân vật ở Khu Chuyền bóng của bạn là vị trí S thuộc Date Tech, trong lượt tiếp theo của đối thủ, nếu điểm Phòng thủ Chặn của họ là 6- thì họ chặn thất bại.",
  "[Pha Chặn bóng][Trên tay]\n〔Bỏ lá này từ trên tay〕: Đưa 3 lá trên cùng bộ bài vào Khu bỏ bài. Nếu tất cả đều là lá Date Tech, bạn có thể đưa tối đa 1 lá Nhân vật Date Tech không có kỹ năng từ Khu bỏ bài vào vị trí Chắn biên.",
  "[Ra sân][Khu Chặn bóng]\nNếu trong Khu Sự kiện của đối thủ có 4+ lá có thể chơi ở pha [Chuyền] hoặc [Đập], nhân vật này nhận +5 điểm Chặn.",
  "[Ra sân][Khu Đập bóng]\nNếu nhân vật ở Khu Chuyền bóng của bạn là vị trí S thuộc Shiratorizawa, bạn có thể trả 3 Ý chí để dùng kỹ năng này. Nhân vật này nhận +3 điểm Đập. Đưa tối đa 2 Ý chí từ Khu Đỡ bóng của đối thủ vào Khu bỏ bài của họ.",
  "[Ra sân][Khu Chặn bóng]\nBạn có thể tung đồng xu 1 lần để dùng kỹ năng này. Nếu mặt ngửa, nhân vật này nhận +4 điểm Chặn.\nNếu mặt sấp, đưa 3 lá trên cùng bộ bài của bạn vào Khu bỏ bài.",
  "[Ra sân][Khu Chặn bóng]\nBạn có thể dùng kỹ năng này nếu điểm Tấn công của đối thủ là 4+. Kích hoạt [Chạm tay chặn (2)].",
  "[Ra sân][Khu Chuyền bóng]\nNếu toàn bộ nhân vật của bạn đều thuộc Shiratorizawa, bạn có thể trả 2 Ý chí để dùng kỹ năng này. Nhân vật này nhận +2 điểm Chuyền. Sau đó, nếu tất cả Ý chí vừa trả đều là vị trí S, bạn có thể chuyển tối đa 1 Ý chí Shiratorizawa sang Khu Đập bóng.",
  "[Ra sân][Khu Đập bóng]\nNếu nhân vật này ra sân từ trên tay đè lên nhân vật tên “Wakatoshi Ushijima” và bạn có 3- lá trên tay, nhân vật này nhận +2 điểm Đập.",
  "[Ra sân][Khu Đỡ bóng]\nBạn có thể trả 3 Ý chí để dùng kỹ năng này. Nhân vật này nhận +2 điểm Đỡ.",
  "[Ra sân][Khu Chuyền bóng]\nBạn có thể trả 3 Ý chí để dùng kỹ năng này. Nhân vật này nhận +2 điểm Chuyền. Thêm tối đa 1 “Hajime Iwaizumi” từ Khu bỏ bài lên tay.",
  "[Ra sân][Khu Đỡ bóng]\nNếu đối thủ có 3- lá trên tay, bạn có thể trả 3 Ý chí để dùng kỹ năng này. Nhân vật này nhận +7 điểm Đỡ.",
  "[Ra sân][Khu Đỡ bóng]\nBạn có thể trả 2 Ý chí để dùng kỹ năng này. Rút bài cho đến khi bạn có 3 lá trên tay.",
  "Khi một nhân vật có điểm Đập gốc bằng 3 vào Khu Đập bóng từ trên tay, nếu nhân vật này đang ở Khu Chuyền bóng, bạn có thể đưa lá trên cùng bộ bài vào Khu bỏ bài để dùng kỹ năng này. Nhân vật này nhận +1 điểm Chuyền. Đưa 1 Ý chí từ Khu Đập bóng vào Khu Đập bóng.",
  "[Ra sân][Khu Đỡ bóng]\nBạn có thể trả 2 Ý chí để dùng kỹ năng này. Nhân vật này nhận +3 điểm Đỡ. Nếu nhân vật ở Khu Đập bóng của đối thủ có điểm Đập gốc bằng 0, nhân vật này nhận thêm +3 điểm Đỡ.",
  "[Ra sân][Khu Đỡ bóng]\nBạn có thể trả 2 Ý chí để dùng kỹ năng này. Xem 2 lá trên cùng bộ bài. Lật tối đa 1 lá Nhân vật Nekoma trong số đó và thêm lên tay. Đặt các lá còn lại xuống đáy bộ bài theo thứ tự tùy ý.",
  "[Ra sân][Trên sân]\nBạn có thể bỏ 2 lá từ trên tay. Nếu không làm vậy, đặt tất cả chỉ số của nhân vật này về 0.",
  "[Ra sân][Khu Chuyền bóng]\nBạn có thể đưa 3 lá trên cùng bộ bài vào Khu bỏ bài và trả 2 Ý chí để dùng kỹ năng này. Nhân vật này nhận +2 điểm Chuyền. Trong lượt này, các nhân vật tên “Kotaro Bokuto” của bạn không thể dùng kỹ năng.",
  "[Ra sân][Khu Chuyền bóng]\nĐưa tối đa 1 lá trên cùng bộ bài vào Khu bỏ bài. Nếu đó là lá Nhân vật Fukurodani, bạn có thể bỏ 1 lá từ trên tay để dùng hiệu ứng sau: Kích hoạt [Chuyền hai bỏ nhỏ (3)].",
  "[Ra sân][Khu Đỡ bóng]\nBạn có thể trả 4 Ý chí để dùng kỹ năng này. Rút 2 lá. Đặt 1 lá từ trên tay lên đỉnh hoặc xuống đáy bộ bài. Nhân vật này nhận +3 điểm Đỡ.",
  "[Ra sân][Khu Đỡ bóng]\nBạn có thể trả 2 Ý chí để dùng kỹ năng này. Rút 1 lá. Nhân vật này nhận +2 điểm Đỡ.",
  "[Ra sân][Khu Đập bóng]\nBạn có thể trả 3 Ý chí để dùng kỹ năng này. Nhân vật này nhận +4 điểm Đập. Thêm tối đa 1 lá Nohebi từ Khu Sự kiện lên tay. Nếu có thêm, bỏ 1 lá từ trên tay.",
  "[Ra sân][Khu Giao bóng]\nBạn có thể trả 1 Ý chí để dùng kỹ năng này. Nếu lá bạn trả là lá Nohebi, nhân vật này nhận +2 điểm Giao. Trong lượt tiếp theo của đối thủ, mỗi khi nhân vật vị trí S vào Khu Chuyền bóng của họ, nhân vật đó bị −1 điểm Chuyền.",
  "[Ra sân][Khu Đập bóng]\nNếu nhân vật này ra sân đè lên nhân vật tên “Ryunosuke Tanaka”, bạn có thể trả 4 Ý chí để dùng kỹ năng này. Nhân vật này nhận +2 điểm Đập.",
  "Khi chơi lá này, xem tên lá bài là “Atsumu Miya” hoặc “Osamu Miya” thay cho “Miya Twins”.",
  "Khi chơi lá này, xem tên lá bài là “Atsumu Miya” hoặc “Osamu Miya” thay cho “Miya Twins”. (Tên đã chọn có hiệu lực đến hết lượt này. Lá này tính là 1 nhân vật khi đếm số nhân vật trên sân.)",
  "Khi chơi lá này, xem tên lá bài là “Daichi Sawamura” hoặc “Tetsuro Kuroo” thay cho “Sawamura · Kuroo”. (Tên đã chọn có hiệu lực đến hết lượt này. Lá này tính là 1 nhân vật khi đếm số nhân vật trên sân.)",
  "Khi chơi lá này, xem tên lá bài là “Daichi Sawamura” hoặc “Tetsuro Kuroo” thay cho “Sawamura · Kuroo”.",
  "[Đập]\n1 nhân vật Karasuno của bạn nhận +1 điểm Đập. Trong lượt tiếp theo của đối thủ, khi đối thủ tuyên bố Thua set (Lost), đặt tối đa 1 lá Nhân vật Karasuno từ trên tay vào Ý chí của một khu vực trên sân bạn.",
  "[Rút bài]\nRút 1 lá. Bạn có thể đặt 1 lá HLV trưởng, Cựu HLV trưởng hoặc HLV từ Khu Sự kiện của đối thủ xuống đáy bộ bài của họ để dùng kỹ năng này. Xem 3 lá trên cùng bộ bài của bạn. Lật tối đa 1 lá Nhân vật Karasuno trong số đó và thêm lên tay. Đặt các lá còn lại xuống đáy bộ bài theo thứ tự tùy ý.",
  "[Đỡ]\nRút 1 lá. Bạn có thể đặt lại điểm Đỡ của 1 nhân vật Karasuno ở Khu Đỡ bóng về điểm Đỡ gốc của nó. Sau đó, 1 nhân vật Karasuno của bạn nhận +1 điểm Đỡ.",
  "[Đập]\nRút 1 lá. 1 nhân vật tên “Ryunosuke Tanaka” của bạn nhận +1 điểm Đập. Nếu nhân vật ở Khu Đập bóng của bạn là “Ryunosuke Tanaka”, trong lượt tiếp theo của đối thủ, lần đầu tiên một Chắn biên ra sân, đưa nhân vật đó vào Khu bỏ bài.",
  "[Đỡ]\nRút 1 lá. Đưa tối đa 1 lá Ý chí vị trí Li từ Khu Đỡ bóng vào Khu Đỡ bóng.",
  "[Đỡ]\nRút 1 lá. 1 nhân vật Inarizaki của bạn nhận +1 điểm Đỡ. Nếu trong Khu Sự kiện của bạn có 2+ lá Inarizaki có thể chơi ở pha [Giao], [Chuyền] hoặc [Đập], nhân vật đó nhận thêm +1 điểm Đỡ.",
  "[Đỡ]\n1 nhân vật Inarizaki của bạn nhận +1 điểm Đỡ. Bạn có thể bỏ 1 lá Inarizaki từ trên tay để dùng hiệu ứng sau: Rút 2 lá.",
  "[Giao][Rút bài]\nBạn có thể dùng kỹ năng này nếu toàn bộ nhân vật của bạn đều thuộc Inarizaki. Rút 1 lá. Nếu đang trong Pha Giao bóng, trong lượt tiếp theo của đối thủ, mỗi khi nhân vật không có kỹ năng vào Khu Đỡ bóng của họ, nhân vật đó bị −1 điểm Đỡ. Nếu nhân vật ở Khu Giao bóng của bạn là “Atsumu Miya”, nhân vật đó bị trừ thêm −1 điểm Đỡ.",
  "[Đập]\nRút 1 lá. Nếu nhân vật ở Khu Chuyền bóng là “Atsumu Miya” và nhân vật ở Khu Đập bóng là “Osamu Miya”, bạn có thể dùng tất cả hiệu ứng sau:\n▶ Đưa tối đa 1 Ý chí “Atsumu Miya” vào Khu Chuyền bóng.\n▶ Đưa tối đa 1 Ý chí “Osamu Miya” vào Khu Đập bóng.\n▶ Tăng +1 cho 1 chỉ số của một nhân vật Inarizaki của bạn.",
  "[Đập]\nRút 1 lá. Nếu nhân vật ở Khu Chuyền bóng là “Atsumu Miya” và nhân vật ở Khu Đập bóng là “Osamu Miya”, bạn có thể dùng tất cả hiệu ứng sau:\n▶ Đưa tối đa 1 Ý chí “Atsumu Miya” vào Khu Chuyền bóng.\n▶ Đưa tối đa 1 Ý chí “Osamu Miya” vào Khu Đập bóng.\n▶ Tăng +1 cho 1 chỉ số của một nhân vật Inarizaki của bạn.",
  "[Đập]\nRút 1 lá. 1 nhân vật Inarizaki của bạn nhận +1 điểm Đập. Nếu nhân vật ở Khu Chuyền bóng là “Osamu Miya” và nhân vật ở Khu Đập bóng là “Atsumu Miya”, trong lượt tiếp theo đối thủ không thể chơi lá Sự kiện dùng ở pha [Chặn].",
  "[Rút bài]\nThêm tối đa 1 “Atsumu Miya”, tối đa 1 “Osamu Miya” và tối đa 1 “Miya Twins” từ Khu bỏ bài lên tay. Nếu bạn thêm đủ 3 lá, bỏ 1 lá từ trên tay.",
  "[Chặn][Đỡ]\nRút 1 lá. Chọn một trong các hiệu ứng sau:\n▶ 1 nhân vật Date Tech có điểm Chặn bằng 3 của bạn nhận +1 điểm Chặn.\n▶ 1 nhân vật Date Tech của bạn nhận +1 điểm Đỡ.",
  "[Chặn]\nRút 1 lá. 1 nhân vật Date Tech của bạn nhận +1 điểm Chặn. Nếu trong Khu Sự kiện của đối thủ có 4+ lá có thể chơi ở pha [Chuyền] hoặc [Đập], nhân vật đó nhận thêm +6 điểm Chặn. Trong lượt này, khi bạn chặn bóng thành công, kích hoạt [Chặn đứng (7)].",
  "[Chặn][Rút bài]\nRút 1 lá. Nếu Chắn giữa của bạn là nhân vật Date Tech năm 3, thêm tối đa 1 nhân vật Date Tech năm 1 hoặc năm 2 từ trên sân bạn lên tay. Nếu có thêm, bỏ 1 lá từ trên tay.",
  "[Chặn]\nRút 1 lá. 1 nhân vật Date Tech của bạn nhận +1 điểm Chặn. Nếu bạn có 2+ nhân vật Date Tech ở Khu Chặn bóng, trong lượt này khi chặn thành công sẽ kích hoạt [Chặn đứng (5)]. Nếu có đủ 3 nhân vật, trong lượt tiếp theo của đối thủ, mỗi khi nhân vật vào Khu Đỡ bóng của họ sẽ bị −1 điểm Đỡ.",
  "[Đỡ]\nRút 1 lá. 1 nhân vật Shiratorizawa của bạn nhận +1 điểm Đỡ. Bạn có thể bỏ 1 lá Nhân vật Shiratorizawa không có kỹ năng từ trên tay để dùng hiệu ứng sau: Nhân vật đó nhận thêm +2 điểm Đỡ.",
  "[Rút bài]\nThêm tối đa 2 lá Nhân vật Shiratorizawa không có kỹ năng từ Khu bỏ bài lên tay. Nếu thêm đủ 2 lá, bỏ 1 lá từ trên tay.",
  "[Đập]\n[1 lần/lượt] Rút 1 lá. 1 nhân vật Shiratorizawa của bạn nhận +1 điểm Đập. Nếu nhân vật ở Khu Chuyền bóng là “Kenjiro Shirabu” và nhân vật ở Khu Đập bóng có điểm Đập gốc bằng 3, bạn có thể dùng hiệu ứng sau: Đưa tối đa 1 “Wakatoshi Ushijima” từ Ý chí ở Khu Đập bóng vào Khu Đập bóng, và nhân vật đó nhận +1 điểm Đập.",
  "[Đập]\nRút 1 lá. 1 nhân vật Shiratorizawa của bạn nhận +1 điểm Đập. Nếu nhân vật ở Khu Đập bóng là “Wakatoshi Ushijima”, trong lượt tiếp theo đối thủ không thể đưa nhân vật vị trí MB từ trên tay vào Khu Chặn bóng.",
  "[Đập][1 lần/lượt]\nRút 1 lá. 1 nhân vật Shiratorizawa của bạn nhận +1 điểm Đập. Nếu nhân vật ở Khu Đập bóng là “Tsutomu Goshiki”, bạn có thể bỏ 1 “Wakatoshi Ushijima” từ trên tay để dùng kỹ năng này. Nhân vật đó nhận thêm +1 điểm Đập.",
  "[Rút bài]\nNếu bạn có 4- lá trên tay, thêm 1 “Suguru Daisho” từ Khu bỏ bài lên tay. Nếu có thêm bài lên tay, thêm tối đa 1 Ý chí Nohebi từ trên sân bạn lên tay.",
  "[Chặn][Đỡ][Đập]\n[1 lần/lượt] Rút 1 lá. Chọn 1 chỉ số của một nhân vật tên “Lev Haiba” của bạn. Chỉ số đó nhận +1.",
  "[Ra sân][Khu Đập bóng]\nBạn có thể trả 2 Ý chí để dùng kỹ năng này. Nhân vật này nhận +2 điểm Đập.",
  "[Ra sân][Khu Chuyền bóng]\nBạn có thể trả 2 Ý chí để dùng kỹ năng này. Nhân vật này nhận +2 điểm Chuyền.",
  "[Ra sân][Khu Chặn bóng]\nNếu điểm Tấn công của đối thủ là 4-, bạn có thể trả 1 Ý chí để dùng kỹ năng này. Rút 1 lá.",
  "[Ra sân][Khu Đỡ bóng]\nBạn có thể trả 3 Ý chí để dùng kỹ năng này. Rút 1 lá. Nhân vật này nhận +2 điểm Đỡ.",
  "[Ra sân][Khu Đỡ bóng]\nBạn có thể bỏ 1 lá từ trên tay để dùng kỹ năng này. Nhân vật này nhận +3 điểm Đỡ.",
  "[Đỡ]\nRút 1 lá. 1 nhân vật của bạn nhận +1 điểm Đỡ. Nếu điểm Đỡ của nhân vật đó là 4-, nhận thêm +1 điểm Đỡ.",
  "[Đập]\nRút 1 lá. 1 nhân vật Karasuno của bạn nhận +1 điểm Đập. Nếu nhân vật ở Khu Chuyền bóng là “Tobio Kageyama” và nhân vật ở Khu Đập bóng là “Shoyo Hinata”, trong lượt tiếp theo đối thủ chỉ được đưa 1- nhân vật vào Khu Chặn bóng.",
  "[Ra sân][Khu Chuyền bóng]\nBạn có thể trả 2 Ý chí để dùng kỹ năng này. Nhân vật này nhận +1 điểm Chuyền. Trong lượt tiếp theo của đối thủ, mỗi khi nhân vật của họ vào Khu Đập bóng, nhân vật đó bị −2 điểm Đập.",
  "[Ra sân][Khu Chặn bóng]\nBạn có thể trả 1 Ý chí để dùng kỹ năng này. Trong lượt này, khi bạn chặn bóng thành công, kích hoạt [Chặn đứng (5)].",
  "[Ra sân][Khu Đỡ bóng]\nBạn có thể bỏ 1 lá từ trên tay để dùng kỹ năng này. Nhân vật này nhận +2 điểm Đỡ.",
  "Khi nhân vật của bạn vào Khu Chặn bóng, nếu nhân vật này đang ở Khu Đập bóng, bạn có thể trả 2 Ý chí để dùng kỹ năng này. Đưa nhân vật này vào Khu Chặn bóng ở vị trí Chắn biên. (Nếu Khu Chặn bóng đã có “Lev Haiba” hoặc đã đủ 3 nhân vật thì không thể đưa vào.)",
  "[Ra sân][Khu Đỡ bóng]\nBạn có thể trả 2 Ý chí để dùng kỹ năng này. Rút 1 lá.",
  "[Chặn][Đỡ]\nRút 1 lá. Sau đó chọn một trong các hiệu ứng sau:\n▶ 1 nhân vật tên “Tetsuro Kuroo” ở Khu Chặn bóng của bạn nhận +1 điểm Chặn.\n▶ 1 nhân vật của bạn nhận +1 điểm Đỡ.",
  "[Rút bài]\nRút 1 lá. Xem 3 lá trên cùng bộ bài. Lật tối đa 1 lá tên “Lev Haiba” hoặc “So Inuoka” trong số đó và thêm lên tay. Đặt các lá còn lại xuống đáy bộ bài theo thứ tự tùy ý.",
  "[Ra sân][Khu Chuyền bóng]\nBạn có thể trả 2 Ý chí để dùng kỹ năng này. Nhân vật này nhận +1 điểm Chuyền. Thêm tối đa 1 lá “ĐIỀU QUAN TRỌNG LÀ - HÔM NAY CHÚNG TA SẼ LÀM GÌ?” từ Khu Sự kiện lên tay. Nếu có thêm bài lên tay, đặt 1 lá từ trên tay xuống đáy bộ bài.",
  "[Ra sân][Khu Đập bóng]\nNếu nhân vật ở Khu Chuyền bóng của bạn là “Atsumu Miya”, bạn có thể đặt 1 lá từ trên tay xuống đáy bộ bài để dùng kỹ năng này. Nhân vật này nhận +2 điểm Đập.",
  "[Ra sân][Khu Giao bóng]\nBạn có thể đưa 1 lá Sự kiện từ trên tay vào Khu Sự kiện để dùng kỹ năng này. Rút 1 lá. Sau đó chọn một trong các hiệu ứng sau:\n▶ Nhân vật này nhận +1 điểm Giao.\n▶ Trong lượt tiếp theo của đối thủ, mỗi khi nhân vật vào Khu Chuyền bóng của họ, nhân vật đó bị −2 điểm Chuyền.\n(Không thể kích hoạt hiệu ứng của lá Sự kiện được đặt bằng kỹ năng này.)",
  "[Ra sân][Khu Đập bóng]\nBạn có thể trả 5 Ý chí để dùng kỹ năng này. Nhân vật này nhận +2 điểm Đập.",
  "[Ra sân][Khu Đỡ bóng]\nBạn có thể trả 2 Ý chí để dùng kỹ năng này. Nhân vật này nhận +2 điểm Đỡ.",
  "[Đỡ]\nRút 1 lá. 1 nhân vật Inarizaki của bạn nhận +1 điểm Đỡ. Sau đó, bạn có thể trả 4 Ý chí từ Khu Đỡ bóng để dùng hiệu ứng sau: Rút 1 lá.",
  "[Chuyền][Đập]\nNếu nhân vật ở Khu Chuyền bóng là “Atsumu Miya” hoặc “Osamu Miya”, bạn có thể dùng kỹ năng này. Rút 1 lá. Sau đó, nhân vật đó nhận +1 điểm Chuyền.",
  "[Ra sân][Khu Đập bóng]\nBạn có thể bỏ 1 lá trên tay để dùng kỹ năng này. Nhân vật này nhận +2 điểm Đập.",
  "[Ra sân][Khu Chuyền bóng]\nBạn có thể trả 2 Ý chí để dùng kỹ năng này. Rút 1 lá.",
  "Khi chơi lá này, xem tên lá bài là “Shoyo Hinata” hoặc “Tobio Kageyama” thay cho “Hinata · Kageyama”. (Tên đã chọn có hiệu lực đến hết lượt này. Lá này tính là 1 nhân vật khi đếm số nhân vật trên sân.)",
  "Khi chơi lá này, xem tên lá bài là “Kei Tsukishima” hoặc “Tadashi Yamaguchi” thay cho “Tsukishima · Yamaguchi”. (Tên đã chọn có hiệu lực đến hết lượt này. Lá này tính là 1 nhân vật khi đếm số nhân vật trên sân.)",
  "Khi chơi lá này, xem tên lá bài là “Yutaro Kindaichi” hoặc “Akira Kunimi” thay cho “Kindaichi · Kunimi”. (Tên đã chọn có hiệu lực đến hết lượt này. Lá này tính là 1 nhân vật khi đếm số nhân vật trên sân.)",
  "Khi chơi lá này, xem tên lá bài là “Wakatoshi Ushijima” hoặc “Tsutomu Goshiki” thay cho “Ushijima · Goshiki”. (Tên đã chọn có hiệu lực đến hết lượt này. Lá này tính là 1 nhân vật khi đếm số nhân vật trên sân.)",
  "[Ra sân][Khu Đỡ bóng]\nNếu điểm Tấn công Giao bóng hoặc điểm Tấn công Đập bóng của đối thủ là 2-, bạn có thể thực hiện tất cả hiệu ứng sau:\n▶ [Bước một chuẩn (1)].\n▶ Bạn có thể trả 1 Ý chí để dùng kỹ năng này. Rút 1 lá.",
  "Khi nhân vật tên “Lev Haiba” vào Khu Đập bóng của bạn, nếu nhân vật này đang ở Khu Đỡ bóng, bạn có thể trả 2 Ý chí để dùng kỹ năng này. Nhân vật đó nhận +1 điểm Đập.",
  "[Ra sân][Khu Chuyền bóng]\nBạn có thể trả 3 Ý chí để dùng kỹ năng này. Nhân vật này nhận +2 điểm Chuyền. Đối thủ xáo toàn bộ bài trên tay vào bộ bài rồi rút lại 4 lá.",
  "[Ra sân][Khu Đập bóng]\nNếu nhân vật ở Khu Chuyền bóng của bạn là “Toru Oikawa”, bạn có thể trả 3 Ý chí để dùng kỹ năng này. Nhân vật này nhận +2 điểm Đập. Nếu đối thủ có 3+ lá trên tay, họ phải bỏ 1 lá.",
  "[Ra sân][Khu Đỡ bóng]\nBạn có thể trả 4 Ý chí để dùng kỹ năng này. Nhân vật này nhận +4 điểm Đỡ.",
  "[Ra sân][Khu Giao bóng][Khu Chặn bóng][Khu Đập bóng]\nTrong lượt tiếp theo của đối thủ, mỗi khi họ thêm bài lên tay không phải bằng cách rút bài, họ phải đưa 3 lá trên cùng bộ bài vào Khu bỏ bài.",
  "[Ra sân][Khu Chuyền bóng]\nBạn có thể trả 2 Ý chí để dùng kỹ năng này. Đưa tối đa 1 lá từ Khu Sự kiện của đối thủ vào Khu bỏ bài của họ. Trong lượt tiếp theo của đối thủ, mỗi khi nhân vật vào Khu Đỡ bóng của họ, nhân vật đó bị −2 điểm Đỡ.",
  "[Rút bài]\nThêm tối đa 1 “Shoyo Hinata” và tối đa 1 “Tobio Kageyama” từ Khu bỏ bài lên tay.",
  "[Đỡ]\n[1 lần/lượt] Nhân vật Nekoma ở Khu Đỡ bóng của bạn nhận +2 điểm Đỡ.\nNếu nhân vật đó là “Yuki Shibayama”, rút 1 lá.",
  "[Đập]\nRút 1 lá. 1 nhân vật Fukurodani của bạn nhận +1 điểm Đập.\nNếu nhân vật ở Khu Chuyền bóng là “Keiji Akaashi” và nhân vật ở Khu Đập bóng là “Kotaro Bokuto”, trong lượt tiếp theo của đối thủ, mỗi khi nhân vật vào Khu Chặn bóng ở vị trí Chắn giữa, nhân vật đó bị −2 điểm Chặn.",
  "[Ra sân][Khu Đập bóng]\nBạn có thể bỏ 1 lá từ trên tay và hô “Tung cánh nào, Quạ con!” để dùng kỹ năng này. Nhân vật này nhận +3 điểm Đập.",
  "Khi chơi lá này, xem tên lá bài là “Yu Nishinoya” hoặc “Asahi Azumane” thay cho “Nishinoya · Azumane”. (Tên đã chọn có hiệu lực đến hết lượt này. Lá này tính là 1 nhân vật khi đếm số nhân vật trên sân.)",
  "Khi chơi lá này, xem tên lá bài là “Takanobu Aone” hoặc “Kenji Futakuchi” thay cho “Aone · Futakuchi”. (Tên đã chọn có hiệu lực đến hết lượt này. Lá này tính là 1 nhân vật khi đếm số nhân vật trên sân.)",
  "Khi chơi lá này, xem tên lá bài là “Tobio Kageyama” hoặc “Koshi Sugawara” thay cho “Kageyama · Sugawara”. (Tên đã chọn có hiệu lực đến hết lượt này. Lá này tính là 1 nhân vật khi đếm số nhân vật trên sân.)",
  "Khi chơi lá này, xem tên lá bài là “Kenjiro Shirabu” hoặc “Eita Semi” thay cho “Shirabu · Semi”. (Tên đã chọn có hiệu lực đến hết lượt này. Lá này tính là 1 nhân vật khi đếm số nhân vật trên sân.)",
  "[Ra sân][Khu Chặn bóng][Khu Đỡ bóng]\nBạn có thể đưa 1 lá Sự kiện Nekoma từ trên tay vào Khu Sự kiện để dùng kỹ năng này. Rút 1 lá. Chọn 1 chỉ số của nhân vật này. Chỉ số đó nhận +3.",
  "[Pha Chặn bóng][Trên tay]\n〔Bỏ lá này từ trên tay〕: Đưa 2 lá trên cùng bộ bài vào Khu bỏ bài. Nếu tất cả đều là lá Date Tech, 1 nhân vật Date Tech của bạn nhận +2 điểm Chặn.",
  "[Ra sân][Khu Chặn bóng]\nBạn có thể bỏ 1 lá Shiratorizawa từ trên tay để dùng kỹ năng này. Nhân vật này nhận +3 điểm Chặn. Nếu đối thủ có 2- lá trên tay, nhân vật này nhận thêm +2 điểm Chặn.",
  "[Ra sân][Khu Đập bóng]\nBạn có thể trả 2 Ý chí để dùng kỹ năng này. Nếu có 6+ lá Nhân vật Inarizaki khác tên trong Khu bỏ bài của bạn, nhân vật này nhận +3 điểm Đập.",
  "[Ra sân][Khu Đỡ bóng]\nBạn có thể trả 2 Ý chí để dùng kỹ năng này. Nhân vật này nhận +3 điểm Đỡ. Nếu điểm Tấn công Giao bóng của đối thủ là 2-, thêm tối đa 1 lá Nhân vật Inarizaki từ Khu bỏ bài lên tay.",
  "[Giao][Rút bài]\n[1 lần/lượt] Bạn có thể cầm lá này bằng hai tay, hô to “TADASHI!!” rồi đặt vào Khu Sự kiện. Rút 1 lá. Nếu đang trong Pha Giao bóng và nhân vật ở Khu Giao bóng là “Tadashi Yamaguchi”, rút thêm 1 lá và đặt điểm Giao của nhân vật đó thành 6.",
  "[Đập]\nRút 1 lá. Trong lượt tiếp theo của đối thủ, điểm Tấn công của bạn không thể bị giảm. Nếu nhân vật ở Khu Đập bóng là “Hajime Iwaizumi”, bạn có thể trả 2 Ý chí từ Khu Đập bóng để dùng hiệu ứng sau: Nhân vật đó nhận +2 điểm Đập.",
  "[Chặn]\nNếu toàn bộ nhân vật của bạn đều thuộc Shiratorizawa, rút 1 lá. 1 nhân vật tên “Satori Tendo” của bạn nhận +1 điểm Chặn. Nếu có “Satori Tendo” ở Khu Chặn bóng và đối thủ có 2- lá trên tay, trong lượt này khi bạn chặn bóng thành công, kích hoạt [Chặn đứng (8)]."
];

const cards = JSON.parse(fs.readFileSync(CARDS_PATH, 'utf8'));
const uniqueEn = [...new Set(cards.map((c) => c.skill).filter(Boolean))];

if (uniqueEn.length !== VI_BY_INDEX.length) {
  throw new Error(`Mismatch: uniqueEn=${uniqueEn.length}, VI_BY_INDEX=${VI_BY_INDEX.length}`);
}

// Normalize all en-dashes, em-dashes, and unicode minus signs to standard '-'
const cleanDash = (s) => String(s || '').replace(/[\u2013\u2014\u2212]/g, '-');

const dict = {};
uniqueEn.forEach((en, i) => {
  dict[en] = cleanDash(VI_BY_INDEX[i]);
});

fs.writeFileSync(DICT_PATH, JSON.stringify(dict, null, 2), 'utf8');

let translatedCount = 0;
let missing = 0;
for (const c of cards) {
  if (c.skill) {
    if (dict[c.skill]) {
      c.skillEn = c.skill;
      c.skillVi = dict[c.skill];
      translatedCount++;
    } else {
      missing++;
    }
  } else {
    c.skillEn = '';
    c.skillVi = '';
  }
}

fs.writeFileSync(CARDS_PATH, JSON.stringify(cards, null, 2), 'utf8');
console.log(`Translated ${translatedCount} cards (${uniqueEn.length} unique skills). Missing: ${missing}`);
