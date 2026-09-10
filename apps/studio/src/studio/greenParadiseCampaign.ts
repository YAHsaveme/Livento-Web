import presenterImage from "../../assets/liveavatar-graham-black-suit.webp";
import presenterVideo from "../../assets/avatar/liveavatar-vinh-tien-presenter-voiced-music.webm";
import backgroundImage from "../../assets/vinhomes-green-paradise.png";
import showcaseVideo from "../../assets/vinh-tien-project-showcase-optimized.mp4";
import dualHostMasterVideo from "../../assets/campaigns/vinh-tien-dual-host-master-optimized.mp4";

export type CampaignCue = {
  id: string;
  title: string;
  timecode: string;
  durationSeconds: number;
  narration: string;
  voiceAudio?: string;
  startsShowcase?: boolean;
};

export type LivestreamCampaign = {
  id: string;
  projectName: string;
  campaignTitle: string;
  distributor: string;
  hotline: string;
  language: string;
  estimatedDuration: string;
  presenterImage: string;
  presenterVideo?: string;
  presenterAudioFromVideo?: boolean;
  presenterHoldTimeSeconds?: number;
  presenterContinuationVideo?: string;
  presenterContinuationStartSeconds?: number;
  previewLeadInSeconds?: number;
  previewAudio?: string;
  masterPreviewVideo?: string;
  showcaseStartSeconds?: number;
  showcaseEndSeconds?: number;
  backgroundImage: string;
  showcaseVideo: string;
  cues: CampaignCue[];
};

export const greenParadiseCampaign: LivestreamCampaign = {
  id: "vinh-tien-green-paradise",
  projectName: "VỊNH TIÊN – VINHOMES GREEN PARADISE",
  campaignTitle: "Vịnh Tiên – Một lựa chọn sống và đầu tư đáng tìm hiểu",
  distributor: "PRIME REAL-ESTATE",
  hotline: "090 34 785 23",
  language: "Tiếng Việt",
  estimatedDuration: "1 phút 5 giây",
  presenterImage,
  presenterVideo,
  presenterAudioFromVideo: true,
  previewLeadInSeconds: 0,
  masterPreviewVideo: dualHostMasterVideo,
  showcaseStartSeconds: 11.7,
  showcaseEndSeconds: 60.2,
  backgroundImage,
  showcaseVideo,
  cues: [
    {
      id: "opening",
      title: "Thanh Bình mở đầu câu chuyện",
      timecode: "00:00–00:12",
      durationSeconds: 11.7,
      narration:
        "Dạo này em hay nghe nhiều anh chị nói một câu giống nhau: Muốn tìm một chỗ ở thoải mái hơn, mà cứ loanh quanh mãi không ra. Ở gần trung tâm thì chật, đông, giá cũng không còn dễ chịu. Ra xa hơn thì lại băn khoăn – tiện ích chưa có, sống một mình giữa công trường, biết chừng nào mới đông vui. Nhân tiện đang nói chuyện này, em muốn giới thiệu cho anh chị một nơi mà em nghĩ đáng để biết trước, trước khi mình chốt bất kỳ quyết định nào.",
    },
    {
      id: "project",
      title: "Trúc Ly giới thiệu dự án",
      timecode: "00:12–00:29",
      durationSeconds: 17.15,
      startsShowcase: true,
      narration:
        "Người ta hay nói vui, cả trăm năm Sài Gòn mới có một Quận Nhất mới. Lần này, cái tên đó là Vịnh Tiên. Vị trí thì cũng dễ hình dung thôi: cách Bến Thành khoảng 13 phút đi tàu. Không xa như mình tưởng, mà khu vực lại nằm giữa ba mảng thiên nhiên khác hẳn nội đô – có rừng, có biển, có cả một đô thị đang được quy hoạch theo hướng xanh, thông minh, gọi là Vinhomes Green Paradise. Vài điều cụ thể trong đó, em kể để anh chị dễ hình dung hơn là chỉ nghe tên gọi. Có một nhà hát và trung tâm hội nghị rộng 7 héc-ta, dự kiến là nơi tổ chức các sự kiện, show diễn lớn. Có hai sân golf 150 héc-ta, do Tiger Woods cùng đơn vị thiết kế sân golf hàng đầu thế giới Robert Trent Jones II thực hiện – với người chơi golf, đây là chi tiết khá đáng chú ý. Có khu vui chơi giải trí VinWonders 120 héc-ta. Và một chuỗi đại lộ mua sắm, khách sạn 5 đến 6 sao quốc tế đi kèm. Nói chung là một khu vực được đầu tư khá đồng bộ, chứ không phải kiểu mua đất trước, chờ tiện ích sau như nhiều dự án khác.",
    },
    {
      id: "timing",
      title: "Thanh Bình phân tích cơ hội",
      timecode: "00:29–00:39",
      durationSeconds: 10.15,
      narration:
        "Có một điều em thấy khá thật: những người mua bất động sản có lời nhiều nhất, thường là người mua lúc khu vực còn chưa hình thành hẳn – chứ không phải lúc mọi thứ đã xong xuôi, đông đúc. Vịnh Tiên bây giờ đang ở giai đoạn đó. Quy hoạch đã rõ, chủ đầu tư đã công bố các hạng mục lớn, nhưng giá và quỹ căn vẫn còn ở giai đoạn đầu. Em không nói là ai cũng phải mua. Chỉ là nếu anh chị đang thật sự cân nhắc một chỗ để ở lâu dài, hoặc một khoản đầu tư nhìn xa hơn vài năm, thì đây là loại thông tin đáng để tìm hiểu kỹ, chứ không nên bỏ qua chỉ vì để sau tính.",
    },
    {
      id: "prime",
      title: "Trúc Ly bổ sung thông tin",
      timecode: "00:39–00:53",
      durationSeconds: 13.7,
      narration:
        "Chắc cũng có anh chị thắc mắc, tìm hiểu dự án thì tìm ở đâu cho đúng thông tin, đúng giá. Bên em – PRIME Real-estate – là đại lý phân phối chính thức của Vinhomes, Masterise Homes và MIK Group, nên thông tin đưa ra là thông tin gốc, không qua trung gian. Một vài điều bên em cũng không ngại nói thẳng để anh chị tự đánh giá. PRIME Real-estate từng được Vinhomes trao chứng nhận Đối tác Kiến tạo tại lễ ký kết Vinhomes Saigon Park năm 2026; nằm trong Top 10 đại lý toàn hệ thống, Top 6 đại lý bán chạy nhất tại dự án Vinhomes Green Paradise. Đội ngũ tư vấn phần lớn có bằng cấp chuyên môn thật – Cử nhân, Kỹ sư, Thạc sĩ, Tiến sĩ, và gần như toàn bộ có chứng chỉ hành nghề môi giới. Em nói những điều này không phải để quảng cáo cho oai, mà để anh chị biết là khi hỏi thông tin, mình đang hỏi đúng người hiểu chuyện, chứ không phải hỏi cho có.",
    },
    {
      id: "call-to-action",
      title: "Thanh Bình kết luận",
      timecode: "00:53–01:00",
      durationSeconds: 7.5,
      narration:
        "Vịnh Tiên hiện đang trong giai đoạn nhận thông tin giữ chỗ sớm. Em không thúc anh chị quyết định ngay trong livestream này – bất động sản là khoản đầu tư lớn, nên xứng đáng được tìm hiểu kỹ trước khi quyết định. Nếu sau khi nghe xong, anh chị thấy tò mò, muốn xem thêm mặt bằng, chính sách giá, hay tiến độ thanh toán cụ thể, thì cứ để lại số điện thoại, hoặc gõ VỊNH TIÊN dưới phần bình luận. Bên em sẽ liên hệ lại, gửi thông tin chi tiết để anh chị xem kỹ, không vội vàng. Hoặc nếu muốn trao đổi trực tiếp luôn, gọi hotline 090 34 785 23. PRIME Real-estate – sẵn sàng đồng hành, cung cấp thông tin thật để anh chị tự đưa ra quyết định phù hợp nhất với mình.",
    },
    {
      id: "dual-host-closing",
      title: "Hai người dẫn kết phiên",
      timecode: "01:00–01:05",
      durationSeconds: 5,
      narration: "Thanh Bình và Trúc Ly trở lại sân khấu chính để khép lại phiên giới thiệu.",
    },
  ],
};

export function campaignDurationSeconds(campaign: LivestreamCampaign) {
  return campaign.cues.reduce((total, cue) => total + cue.durationSeconds, 0);
}
