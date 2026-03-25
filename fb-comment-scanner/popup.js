document.getElementById('btnStart').addEventListener('click', () => {
  // L lấy giá trị limit từ input, mặc định là 20
  const limitInput = document.getElementById('limitInput').value;
  const limit = limitInput ? parseInt(limitInput) : 20;

  // Gửi tin nhắn 'START' xuống tab hiện tại kèm theo limit
  chrome.tabs.query({active: true, currentWindow: true}, (tabs) => {
    chrome.tabs.sendMessage(tabs[0].id, {action: "START", limit: limit});
  });
  
  document.getElementById('status').innerText = `Đang chạy (Mục tiêu: ${limit})...`;
  document.getElementById('btnStart').style.display = 'none';
  document.getElementById('btnStop').style.display = 'block';
});

document.getElementById('btnStop').addEventListener('click', () => {
  chrome.tabs.query({active: true, currentWindow: true}, (tabs) => {
    chrome.tabs.sendMessage(tabs[0].id, {action: "STOP"});
  });

  document.getElementById('status').innerText = "Đã dừng.";
  document.getElementById('btnStart').style.display = 'block';
  document.getElementById('btnStop').style.display = 'none';
});

document.getElementById('btnDownload').addEventListener('click', () => {
  chrome.tabs.query({active: true, currentWindow: true}, (tabs) => {
    chrome.tabs.sendMessage(tabs[0].id, {action: "DOWNLOAD"});
  });
});