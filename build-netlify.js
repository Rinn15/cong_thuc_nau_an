const fs = require("node:fs/promises");
const path = require("node:path");

function getApiBaseUrl() {
  const value = process.env.API_BASE_URL && process.env.API_BASE_URL.trim();
  if (!value) {
    throw new Error("Hãy đặt biến môi trường API_BASE_URL trong cấu hình Netlify.");
  }

  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error("API_BASE_URL phải là URL HTTPS hợp lệ của máy chủ API.");
  }

  if (url.protocol !== "https:" || url.pathname !== "/" ||
      url.search || url.hash || url.username || url.password) {
    throw new Error("API_BASE_URL chỉ được chứa URL HTTPS gốc, không thêm /api hoặc thông tin đăng nhập.");
  }

  return url.origin;
}

async function buildNetlifySite() {
  const apiBaseUrl = getApiBaseUrl();
  const outputDirectory = path.join(__dirname, "_site");
  const vendorDirectory = path.join(outputDirectory, "vendor");

  await fs.rm(outputDirectory, { recursive: true, force: true });
  await fs.mkdir(vendorDirectory, { recursive: true });

  for (const fileName of ["index.html", "style.css", "script.js"]) {
    await fs.copyFile(
      path.join(__dirname, fileName),
      path.join(outputDirectory, fileName)
    );
  }

  await fs.copyFile(
    path.join(__dirname, "node_modules", "bootstrap", "dist", "css", "bootstrap.min.css"),
    path.join(vendorDirectory, "bootstrap.min.css")
  );
  await fs.writeFile(
    path.join(outputDirectory, "config.js"),
    "window.BEP_NHA_MINH_API_URL = " + JSON.stringify(apiBaseUrl) + ";\n"
  );

  console.log("Đã tạo frontend Netlify trong _site với API_BASE_URL đã cấu hình.");
}

buildNetlifySite().catch((error) => {
  console.error("Không thể tạo bản Netlify:", error.message);
  process.exitCode = 1;
});
