let isScanning = false;
let scannedData = []; // Mảng chứa dữ liệu đã quét
let scrollInterval = null;
let oldDataCounter = 0; // Biếm đếm số lượng tin cũ để quyết định dừng
let maxLinks = 20; // Default limit

// Lắng nghe lệnh từ Popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "START") {
    if (!isScanning) {
      if (request.limit) {
        maxLinks = request.limit;
      }
      isScanning = true;
      startScanning();
    }
  } else if (request.action === "STOP") {
    stopScanning();
  } else if (request.action === "DOWNLOAD") {
    exportToExcel();
  }
});

function startScanning() {
  console.log("--- BẮT ĐẦU QUÉT ---");
  oldDataCounter = 0; // Reset bộ đếm khi bắt đầu mới
  
  // Hàm cuộn và quét lặp lại mỗi 1 giây (Tăng tốc độ)
  scrollInterval = setInterval(() => {
    // 1. Cuộn xuống cuối trang
    window.scrollTo(0, document.body.scrollHeight);

    // 2. Thực hiện quét DOM
    extractComments();

  }, 1000); // 1000ms = 1 giây
}

function stopScanning() {
  isScanning = false;
  clearInterval(scrollInterval);
  console.log("--- ĐÃ DỪNG ---");
  alert(`Đã dừng! Tổng thu được: ${scannedData.length} dòng.`);
}

function extractComments() {
  // Chiến thuật: Tìm các khối (div) đóng vai trò là container của 1 dòng log
  // Ở Activity Log mới, mỗi dòng thường có role="article" hoặc cấu trúc div lặp lại
  // Chúng ta sẽ quét TẤT CẢ thẻ <a> có href, sau đó lọc.
  
  const links = document.querySelectorAll('a[href*="facebook.com"]');
  
  links.forEach(link => {
    if (!isScanning) return; // Ngừng xử lý ngay nếu đã đủ số lượng hoặc đã bấm dừng
    const href = link.href;
    const text = link.innerText;

    // ĐIỀU KIỆN LỌC (Rất quan trọng):
    // Người dùng yêu cầu chỉ lấy đúng các link có chứa 'comment_id' để tránh lấy nhầm link bài viết gốc code
    
    // Kiểm tra xem link có phải là link bài viết/comment không
    let isTargetLink = href.includes('comment_id');

    // --- BỘ LỌC RÁC NÂNG CAO ---
    // 1. Loại bỏ các link Hashtag
    if (href.includes('/hashtag/')) isTargetLink = false;

    // 2. Loại bỏ link Profile (dạng facebook.com/username?comment_id=... hoặc profile.php?id=...)
    // Mẹo: Link bài viết thường dài và có cấu trúc phức tạp hơn link profile
    if (href.includes('profile.php') && !href.includes('story_fbid')) isTargetLink = false; // Profile ID nhưng không phải bài viết
    
    // Check regex: facebook.com/abc?comment_id (Profile name) -> Bỏ
    // Bài viết thường là: facebook.com/abc/posts/123
    const isProfilePattern = /facebook\.com\/[^\/]+\?/.test(href);
    if (isProfilePattern && !href.includes('permalink.php') && !href.includes('/posts/') && !href.includes('/videos/') && !href.includes('/reel/')) {
        isTargetLink = false;
    }

    // 3. Loại bỏ nếu Text của link rỗng hoặc là tên người (tương đối)
    // Link chuẩn thường là: "Xem", "1 giờ", "20/10/2023"
    // Link rác thường là: "Nguyen Van A", "Xoai Xanh"
    if (!text || text.trim() === "") isTargetLink = false; // Bỏ link không có chữ

    if (isTargetLink) {

        // --- BỘ LỌC NGÀY HÔM NAY ---
        const lowerDate = text.toLowerCase();
        
        // Tạo chuỗi ngày hiện tại (ví dụ: "26 tháng 1, 2026")
        const now = new Date();
        const dateStr = `${now.getDate()} tháng ${now.getMonth() + 1}, ${now.getFullYear()}`;
        
        // Các từ khóa cho thấy bài viết là HÔM NAY (chấp nhận)
        // Bao gồm: phút, giờ, giây, vừa xong, hôm nay, VÀ ngày hiện tại đầy đủ
        const isToday = lowerDate.includes("phút") || 
                        lowerDate.includes("giờ") || 
                        lowerDate.includes("bây giờ") || // Just now
                        lowerDate.includes("vừa xong") || 
                        lowerDate.includes("giây") ||
                        lowerDate.includes("hôm nay") ||
                        lowerDate.includes(dateStr);

        // Các từ khóa cho thấy là QUÁ KHỨ (cần dừng)
        // Bao gồm: hôm qua, ngày, tháng, năm
        // Lưu ý: "3 ngày" -> ngày cũ. "20 tháng 1" -> ngày cũ.
        let isPast = lowerDate.includes("hôm qua") || 
                       lowerDate.includes("ngày") || 
                       lowerDate.includes("tháng") || 
                       lowerDate.includes("năm");

        // Nếu đã xác định là Hôm nay (do chứa ngày hiện tại), thì loại bỏ cờ Quá khứ
        if (isToday) {
            isPast = false;
        }

        if (isPast) {
            oldDataCounter++;
            console.log(`Phát hiện tin cũ (${oldDataCounter}): ${text}`);
            
            // Nếu gặp liên tiếp 2 tin cũ -> CHẮC CHẮN ĐÃ QUA NGÀY HÔM NAY -> DỪNG SỚM
            if (oldDataCounter >= 2) {
                stopScanning();
                alert("Đã quét hết dữ liệu của hôm nay!");
                exportToExcel(); // Tự động tải file luôn
                return;
            }
            return; // Không lưu tin này vào mảng
        } else if (isToday) {
            oldDataCounter = 0; // Reset nếu gặp lại tin mới (đề phòng thứ tự load lộn xộn)
        } else {
            // Trường hợp text lạ (vd: "Xem", "ABC") không chứa từ khóa thời gian
            // Có thể bỏ qua hoặc giữ lại tùy chọn. Ở đây ta tạm giữ lại nếu user muốn an toàn.
            // Nhưng nếu user muốn strict "chỉ hôm nay", ta có thể bỏ qua.
            // Tạm thời giữ lại để tránh mất sót, nhưng không reset counter.
        }
        
        // Tìm ngữ cảnh (Text mô tả hành động). 
        // Thường thẻ <a> nằm trong 1 div, ta tìm div cha cấp cao để lấy text
        // (Đây là phần khó nhất vì DOM Facebook đổi liên tục, ta dùng try-catch)
        let contextText = "Không rõ";
        try {
            // Tìm thẻ cha chứa role='article' gần nhất
            const parentRow = link.closest('[role="article"]'); 
            if (parentRow) {
                contextText = parentRow.innerText.split('\n')[0]; // Lấy dòng đầu tiên
            }
        } catch (e) {}

        // Kiểm tra trùng lặp trước khi push vào mảng
        const exists = scannedData.some(item => item.link === href);
        
        if (!exists) {
            scannedData.push({
                date: text, // Text hiển thị trên link thường là ngày tháng
                content: contextText,
                link: href
            });
            console.log(`Đã tìm thấy: ${contextText} - ${href}`);

            // Cập nhật: Giới hạn đúng maxLinks là dừng
            if (scannedData.length >= maxLinks) {
                stopScanning();
                alert(`Đã lấy đủ ${maxLinks} links!`);
                exportToExcel();
            }
        }
    }
  });
}

// Hàm xuất ra File Excel (.xls)
function exportToExcel() {
  if (scannedData.length === 0) {
    alert("Chưa có dữ liệu nào!");
    return;
  }

  // Tiêu đề file XML cho Excel
  let xmlContent = `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:html="http://www.w3.org/TR/REC-html40">
 <Worksheet ss:Name="Danh sách link">
  <Table>
   <Row>
    <Cell><Data ss:Type="String">Link Comment</Data></Cell>
   </Row>`;

  // Thêm dữ liệu từng dòng
  scannedData.forEach(row => {
    xmlContent += `
   <Row>
    <Cell><Data ss:Type="String">${row.link}</Data></Cell>
   </Row>`;
  });

  xmlContent += `
  </Table>
 </Worksheet>
</Workbook>`;

  const blob = new Blob([xmlContent], { type: "application/vnd.ms-excel" });
  const url = URL.createObjectURL(blob);
  
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute("download", "list_comment_links.xls"); // Đuôi .xls chuẩn Excel
  document.body.appendChild(link);
  link.click();
}