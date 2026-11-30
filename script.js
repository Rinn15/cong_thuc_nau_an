// ================== DỮ LIỆU ==================
var CURRENT_USER_KEY = "kitchen_current_user";
var currentUser = null;

// Đánh giá công thức
var selectedReviewRating = 5;
var totalRecipes = 0;
var adminUsers = [];
var filterTimer;

var ICONS = {
  "Món chính": "🍲",
  "Món phụ": "🥗",
  "Tráng miệng": "🍮",
  "Đồ uống": "🍹"
};

var recipes = [];
var editingId = null;      // id món đang sửa (null = đang thêm mới)
var editingSavedCopy = false;
var detailRecipe = null;   // món đang xem chi tiết
var detailServings = 1;    // số người ăn đang chọn trong trang chi tiết

var reviews = [];

// ================== CẤU HÌNH GIAO TIẾP BACKEND RESTFUL API ==================
var configuredApiUrl = typeof window !== "undefined" && window.BEP_NHA_MINH_API_URL
  ? window.BEP_NHA_MINH_API_URL.replace(/\/+$/, "")
  : "";
var API_URL = configuredApiUrl
  ? configuredApiUrl + "/api"
  : (typeof window !== "undefined" && window.location && window.location.protocol.startsWith("http")) ? "/api" : null;
var TOKEN_KEY = "kitchen_jwt_token";

function getToken() {
  return localStorage.getItem(TOKEN_KEY) || "";
}

function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

async function apiCall(endpoint, method, body) {
  if (!API_URL) {
    throw new Error("Hãy mở ứng dụng qua npm start để kết nối máy chủ.");
  }
  var headers = { "Content-Type": "application/json" };
  var token = getToken();
  if (token) headers["Authorization"] = "Bearer " + token;

  var opts = { method: method || "GET", headers: headers };
  if (body && method !== "GET") {
    opts.body = JSON.stringify(body);
  }

  try {
    var controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    if (controller) {
      opts.signal = controller.signal;
      var timeoutId = setTimeout(function () {
        controller.abort();
      }, 25000);
    }

    var res;
    try {
      res = await fetch(API_URL + endpoint, opts);
    } catch (fetchError) {
      if (controller && controller.signal.aborted) {
        throw new Error("Máy chủ API không phản hồi sau 25 giây. Hãy kiểm tra dịch vụ backend trên Render.");
      }
      throw new Error("Không thể kết nối máy chủ API. Hãy kiểm tra trạng thái dịch vụ backend.");
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
    }
    var responseText = await res.text();
    var data;

    try {
      data = responseText ? JSON.parse(responseText) : {};
    } catch (parseError) {
      throw new Error(
        "Máy chủ hiện không phản hồi dữ liệu hợp lệ. Có thể ứng dụng đang khởi động hoặc database chưa được cấu hình."
      );
    }

    if (!res.ok) {
      var error = new Error(data.message || "Lỗi xử lý yêu cầu!");
      error.status = res.status;
      throw error;
    }
    return data;
  } catch (err) {
    console.warn("API Call Warning (" + endpoint + "):", err.message);
    throw err;
  }
}

// ================== ĐỌC DỮ LIỆU TỪ BACKEND ==================
async function loadData() {
  var myOnly = $("myRecipesOnly") && $("myRecipesOnly").checked;
  var savedOnly = $("savedOnly") && $("savedOnly").checked;
  var params = new URLSearchParams({
    keyword: $("searchInput").value.trim(),
    category: $("filterCategory").value,
    level: $("filterLevel").value,
    sort: $("sortSelect").value,
    favOnly: String($("favOnly").checked)
  });

  if (myOnly && currentUser) {
    params.set("authorId", currentUser.id);
  }

  var endpoint = savedOnly ? "/recipes/saved/all?" : "/recipes?";
  var result = await apiCall(endpoint + params.toString());
  if (!Array.isArray(result.recipes)) {
    throw new Error("Máy chủ trả về danh sách công thức không hợp lệ.");
  }

  recipes = result.recipes;
  totalRecipes = result.total;
  render();
}

// ================== HÀM TIỆN ÍCH ==================
function $(id) {
  return document.getElementById(id);
}

// Chống chèn mã HTML từ dữ liệu người dùng nhập
function escapeHtml(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function displayRecipeName(name) {
  return String(name || "").replace(/\s*\([^)]*\)/g, "").trim();
}

function findRecipe(id) {
  for (var i = 0; i < recipes.length; i++) {
    if (recipes[i].id === id) return recipes[i];
  }
  return null;
}

var toastTimer;
function showToast(message, isError) {
  var toast = $("toast");
  toast.textContent = message;
  toast.className = "toast show" + (isError ? " error" : "");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () {
    toast.className = "toast";
  }, 2500);
}

function openModal(id) {
  $(id).classList.remove("hidden");
}

function closeModal(id) {
  $(id).classList.add("hidden");
}

// ================== HIỂN THỊ DANH SÁCH ==================
function render() {
  var html = "";
  recipes.forEach(function (r) {
    var isSavedCopy = r.isSavedCopy === true;
    var canManage = currentUser &&
      (currentUser.role === "admin" || currentUser.id === r.authorId);
    var favoriteButton = canManage && !isSavedCopy
      ? '<button class="fav-btn" data-action="fav" data-id="' + r.id + '" title="Yêu thích">' +
          (r.favorite ? "❤️" : "🤍") +
        "</button>"
      : "";
    var manageButtons = isSavedCopy
      ? '<button data-action="editSaved" data-id="' + r.id + '">✏️ Sửa bản đã lưu</button>'
      : canManage
      ? '<button data-action="edit" data-id="' + r.id + '">✏️ Sửa</button>' +
        '<button class="delete" data-action="delete" data-id="' + r.id + '">🗑 Xóa</button>'
      : "";

    var isMine = currentUser && (currentUser.id === r.authorId);
    var authorLabel = isSavedCopy
      ? '<span style="background:#fef3c7; color:#92400e; font-size:11px; padding:2px 8px; border-radius:10px; font-weight:600;">Bản lưu riêng</span>'
      : isMine
      ? '<span style="background:#e0f2fe; color:#0369a1; font-size:11px; padding:2px 8px; border-radius:10px; font-weight:600;">Của bạn</span>'
      : (r.author ? '<span style="color:var(--muted); font-size:11px;">👤 ' + escapeHtml(r.author) + '</span>' : '');

    html +=
      '<article class="card">' +
        '<div class="card-top">' + (ICONS[r.category] || "🍽️") +
          favoriteButton +
        "</div>" +
        '<div class="card-body">' +
          "<h3>" + escapeHtml(displayRecipeName(r.name)) + "</h3>" +
          '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">' +
            '<span class="badge">' + escapeHtml(r.category) + "</span>" +
            authorLabel +
          '</div>' +
          '<div class="meta">' +
            "<span>⏱ " + r.time + " phút</span>" +
            "<span>🔥 " + (r.calories || 0) + " calo/phần</span>" +
            "<span>👥 " + r.servings + " người</span>" +
            "<span>📊 " + escapeHtml(r.level) + "</span>" +
          "</div>" +
        "</div>" +
        '<div class="card-actions">' +
          '<button data-action="view" data-id="' + r.id + '" data-saved-copy="' + isSavedCopy + '">👁 Xem chi tiết</button>' +
          manageButtons +
        "</div>" +
      "</article>";
  });

  $("recipeList").innerHTML = html;
  $("emptyState").classList.toggle("hidden", totalRecipes > 0);
  $("resultCount").textContent = recipes.length
    ? "Hiển thị " + recipes.length + " / " + totalRecipes + " công thức"
    : totalRecipes === 0 ? "Chưa có công thức phù hợp." : "Đang tải công thức...";
}

// ================== FORM THÊM / SỬA ==================
function openAddForm() {
  if (!currentUser) {
    showToast("Vui lòng đăng nhập để thêm công thức mới!", true);
    openAuthModal("login");
    return;
  }
  editingId = null;
  editingSavedCopy = false;
  $("formTitle").textContent = "Thêm công thức";
  $("recipeForm").reset();
  clearErrors();
  openModal("formModal");
  $("fName").focus();
}

function openEditForm(id, isSavedCopy) {
  if (!currentUser) {
    showToast("Vui lòng đăng nhập để chỉnh sửa công thức!", true);
    openAuthModal("login");
    return;
  }
  if (isSavedCopy &&
      (!Array.isArray(currentUser.savedRecipeIds) || !currentUser.savedRecipeIds.includes(id))) {
    showToast("Bạn chỉ có thể sửa công thức đang nằm trong mục Đã lưu.", true);
    return;
  }
  var r = findRecipe(id);
  if (!r) return;

  editingId = id;
  editingSavedCopy = Boolean(isSavedCopy);
  $("formTitle").textContent = editingSavedCopy
    ? "Sửa bản đã lưu (công thức gốc không đổi)"
    : "Sửa công thức";
  clearErrors();

  $("fName").value = r.name;
  $("fCategory").value = r.category;
  $("fLevel").value = r.level;
  $("fTime").value = r.time;
  $("fServings").value = r.servings;
  $("fCalories").value = r.calories || "";
  $("fIngredients").value = r.ingredients.join("\n");
  $("fSteps").value = r.steps.join("\n");

  openModal("formModal");
}

// Tách textarea thành mảng, bỏ dòng trống
function toLines(text) {
  return text.split("\n")
    .map(function (line) { return line.trim(); })
    .filter(function (line) { return line !== ""; });
}

function setError(fieldId, errorId, message) {
  $(errorId).textContent = message;
  $(fieldId).classList.toggle("invalid", message !== "");
}

function clearErrors() {
  var fields = [["fName", "errName"], ["fCategory", "errCategory"], ["fTime", "errTime"],
                ["fServings", "errServings"], ["fCalories", "errCalories"],
                ["fIngredients", "errIngredients"], ["fSteps", "errSteps"]];
  fields.forEach(function (f) { setError(f[0], f[1], ""); });
}

function validateForm() {
  var ok = true;
  clearErrors();

  var name = $("fName").value.trim();
  var category = $("fCategory").value;
  var time = Number($("fTime").value);
  var servings = Number($("fServings").value);
  var calories = Number($("fCalories").value);
  var ingredients = toLines($("fIngredients").value);
  var steps = toLines($("fSteps").value);

  // Tên món
  if (name === "") {
    setError("fName", "errName", "Vui lòng nhập tên món."); ok = false;
  } else if (name.length < 2 || name.length > 60) {
    setError("fName", "errName", "Tên món phải từ 2 đến 60 ký tự."); ok = false;
  } else {
    var duplicate = recipes.some(function (r) {
      return r.name.toLowerCase() === name.toLowerCase() && r.id !== editingId;
    });
    if (duplicate) { setError("fName", "errName", "Tên món này đã tồn tại."); ok = false; }
  }

  // Loại món
  if (category === "") {
    setError("fCategory", "errCategory", "Vui lòng chọn loại món."); ok = false;
  }

  // Thời gian
  if (!$("fTime").value || !Number.isInteger(time) || time < 1 || time > 1440) {
    setError("fTime", "errTime", "Thời gian là số nguyên từ 1 đến 1440 phút."); ok = false;
  }

  // Số người ăn
  if (!$("fServings").value || !Number.isInteger(servings) || servings < 1 || servings > 50) {
    setError("fServings", "errServings", "Số người là số nguyên từ 1 đến 50."); ok = false;
  }
  if (!$("fCalories").value || !Number.isInteger(calories) || calories < 1 || calories > 10000) {
    setError("fCalories", "errCalories", "Calo phải là số nguyên từ 1 đến 10000."); ok = false;
  }

  // Nguyên liệu & các bước
  if (ingredients.length === 0) {
    setError("fIngredients", "errIngredients", "Cần ít nhất 1 nguyên liệu."); ok = false;
  }
  if (steps.length === 0) {
    setError("fSteps", "errSteps", "Cần ít nhất 1 bước làm."); ok = false;
  }

  if (!ok) return null;

  return {
    name: name,
    category: category,
    level: $("fLevel").value,
    time: time,
    servings: servings,
    calories: calories,
    ingredients: ingredients,
    steps: steps
  };
}

async function handleSubmit(e) {
  e.preventDefault();
  var data = validateForm();
  if (!data) {
    showToast("Vui lòng kiểm tra lại thông tin!", true);
    return;
  }

  try {
    if (editingId === null) {
      await apiCall("/recipes", "POST", data);
      showToast("Đã thêm món \"" + data.name + "\"");
    } else if (editingSavedCopy) {
      var savedCopyResponse = await apiCall("/recipes/" + editingId + "/saved-copy", "PUT", data);
      showToast(savedCopyResponse.message);
    } else {
      await apiCall("/recipes/" + editingId, "PUT", data);
      showToast("Đã cập nhật món \"" + data.name + "\"");
    }
    closeModal("formModal");
  } catch (err) {
    showToast("Không thể lưu công thức: " + err.message, true);
    return;
  }
  loadData().catch(function (err) {
    showToast("Đã lưu công thức nhưng không tải lại được danh sách: " + err.message, true);
  });
}

// ================== XÓA / YÊU THÍCH ==================
async function deleteRecipe(id) {
  if (!currentUser) {
    showToast("Vui lòng đăng nhập để xóa công thức!", true);
    openAuthModal("login");
    return;
  }
  var r = findRecipe(id);
  if (!r) return;
  if (!confirm("Bạn có chắc muốn xóa món \"" + r.name + "\"?")) return;

  try {
    await apiCall("/recipes/" + id, "DELETE");
    showToast("Đã xóa món \"" + r.name + "\"");
  } catch (err) {
    showToast("Không thể xóa công thức: " + err.message, true);
    return;
  }
  loadData().catch(function (err) {
    showToast("Đã xóa công thức nhưng không tải lại được danh sách: " + err.message, true);
  });
}

async function toggleFavorite(id) {
  try {
    var result = await apiCall("/recipes/" + id + "/favorite", "PATCH");
    showToast(result.message);
  } catch (err) {
    showToast("Không thể cập nhật yêu thích: " + err.message, true);
    return;
  }
  loadData().catch(function (err) {
    showToast("Đã cập nhật yêu thích nhưng không tải lại được danh sách: " + err.message, true);
  });
}

// ================== XEM CHI TIẾT ==================
// Tính lại số lượng nguyên liệu theo số người ăn.
// VD: "500 g thịt bò" với tỉ lệ 2 => "1000 g thịt bò"
function scaleIngredient(line, ratio) {
  var match = line.match(/^(\d+(?:[.,]\d+)?)\s*(.*)$/);
  if (!match) return escapeHtml(line);

  var amount = parseFloat(match[1].replace(",", ".")) * ratio;
  amount = Math.round(amount * 10) / 10;
  return "<b>" + amount + "</b> " + escapeHtml(match[2]);
}

async function openDetail(id, isSavedCopy) {
  try {
    var savedRecipe = isSavedCopy ? findRecipe(id) : null;
    if (isSavedCopy && !savedRecipe) {
      throw new Error("Không tìm thấy bản công thức trong mục Đã lưu.");
    }
    var results = await Promise.all([
      isSavedCopy ? Promise.resolve({ recipe: savedRecipe }) : apiCall("/recipes/" + id),
      apiCall("/reviews/recipe/" + id)
    ]);
    detailRecipe = results[0].recipe;
    reviews = results[1].reviews;
    detailServings = detailRecipe.servings;
    selectedReviewRating = 5;
    renderDetail();
    openModal("detailModal");
    return true;
  } catch (err) {
    showToast("Không thể tải công thức: " + err.message, true);
    return false;
  }
}

function renderDetail() {
  var r = detailRecipe;
  var ratio = detailServings / r.servings;

  var ingredientsHtml = r.ingredients.map(function (line) {
    return "<li>" + scaleIngredient(line, ratio) + "</li>";
  }).join("");

  var stepsHtml = r.steps.map(function (step) {
    return "<li>" + escapeHtml(step) + "</li>";
  }).join("");

  // Lấy các đánh giá của món này (Bảng thứ 4: Reviews)
  var recipeReviews = reviews.filter(function (rv) { return rv.recipeId === r.id; });
  var avgRating = 0;
  if (recipeReviews.length > 0) {
    var sumRating = recipeReviews.reduce(function (acc, rv) { return acc + rv.rating; }, 0);
    avgRating = (sumRating / recipeReviews.length).toFixed(1);
  }

  var reviewsHtml = "";
  if (recipeReviews.length === 0) {
    reviewsHtml = '<p style="color:var(--muted); font-size:13px;">Chưa có đánh giá nào cho món này. Hãy là người đầu tiên chia sẻ cảm nhận!</p>';
  } else {
    recipeReviews.forEach(function (rv) {
      var starsStr = "★".repeat(rv.rating) + "☆".repeat(5 - rv.rating);
      var reviewTime = "Mới đây";
      if (rv.createdAt) {
        try { reviewTime = new Date(rv.createdAt).toLocaleDateString("vi-VN"); } catch (e) {}
      }
      reviewsHtml +=
        '<div class="review-item">' +
          '<div class="review-header">' +
            '<span class="review-user">' + (rv.avatar || "👤") + " " + escapeHtml(rv.userName) + "</span>" +
            '<span class="review-stars">' + starsStr + "</span>" +
          "</div>" +
          '<div class="review-comment">' + escapeHtml(rv.comment) + "</div>" +
          '<div class="review-date">' + reviewTime + "</div>" +
        "</div>";
    });
  }

  var isMyRecipe = currentUser && (r.authorId === currentUser.id);
  var isSaved = currentUser && Array.isArray(currentUser.savedRecipeIds) && currentUser.savedRecipeIds.includes(r.id);
  var actionButtonsHtml =
    '<div class="detail-actions-bar" style="margin: 10px 0 16px 0; display:flex; gap:10px; align-items:center; flex-wrap:wrap;">' +
      (isMyRecipe
        ? '<span class="badge" style="background:#e0f2fe; color:#0369a1; padding:6px 12px; border-radius:8px; font-weight:600;">✨ Công thức của bạn</span>'
        : ('<button type="button" id="btnSaveThisRecipe" class="btn btn-save-recipe ' + (isSaved ? 'saved' : '') + '">' +
            (isSaved ? '✅ Đã lưu vào mục "Đã lưu"' : '🔖 Lưu vào "Đã lưu"') +
           '</button>')) +
    '</div>';

  $("detailContent").innerHTML =
    '<div class="detail">' +
      '<div class="detail-icon">' + (ICONS[r.category] || "🍽️") + "</div>" +
      '<h2 class="detail-title">' + escapeHtml(displayRecipeName(r.name)) + "</h2>" +
      '<div class="meta detail-meta">' +
        "<span>📂 " + r.category + "</span>" +
        "<span>⏱ " + r.time + " phút</span>" +
        "<span>📊 " + r.level + "</span>" +
        (avgRating > 0 ? "<span>⭐ " + avgRating + " (" + recipeReviews.length + " đánh giá)</span>" : "") +
        (r.author ? "<span>👤 " + escapeHtml(r.author) + "</span>" : "") +
      "</div>" +
      actionButtonsHtml +
      '<div class="servings-box">' +
        "<span>👥 Số người ăn:</span>" +
        '<button id="btnMinus">−</button>' +
        "<b>" + detailServings + "</b>" +
        '<button id="btnPlus">+</button>' +
      "</div>" +
      "<h4>🧂 Nguyên liệu</h4>" +
      '<ul class="ingredient-list">' + ingredientsHtml + "</ul>" +
      "<h4>👩‍🍳 Các bước làm</h4>" +
      '<p class="hint">Bấm vào từng bước để đánh dấu đã làm xong.</p>' +
      '<ol class="step-list" id="stepList">' + stepsHtml + "</ol>" +
      '<div class="reviews-section">' +
        "<h4>⭐ Đánh giá & Bình luận (" + recipeReviews.length + ")</h4>" +
        '<form id="reviewForm" class="review-form">' +
          '<label style="font-size:13px; font-weight:600;">Bạn đánh giá món này mấy sao?</label>' +
          '<div class="star-picker" id="starPicker">' +
            '<span class="star-opt active" data-rating="1">★</span>' +
            '<span class="star-opt active" data-rating="2">★</span>' +
            '<span class="star-opt active" data-rating="3">★</span>' +
            '<span class="star-opt active" data-rating="4">★</span>' +
            '<span class="star-opt active" data-rating="5">★</span>' +
          '</div>' +
          '<div class="form-group">' +
            '<textarea id="reviewComment" rows="2" placeholder="Chia sẻ cảm nhận hoặc bí quyết nấu món này..."></textarea>' +
          '</div>' +
          '<div style="text-align:right;">' +
            '<button type="submit" class="btn btn-primary btn-sm">Gửi đánh giá</button>' +
          '</div>' +
        '</form>' +
        '<div class="review-list">' + reviewsHtml + "</div>" +
      '</div>' +
    "</div>";

  var btnSave = $("btnSaveThisRecipe");
  if (btnSave) {
    btnSave.onclick = function () {
      toggleSaveRecipe(r.id);
    };
  }

  $("btnMinus").onclick = function () {
    if (detailServings > 1) { detailServings--; renderDetail(); }
  };
  $("btnPlus").onclick = function () {
    if (detailServings < 50) { detailServings++; renderDetail(); }
  };

  setupReviewForm(r.id);
}

function setupReviewForm(recipeId) {
  var starPicker = $("starPicker");
  var reviewForm = $("reviewForm");
  if (!starPicker || !reviewForm) return;

  starPicker.onclick = function (e) {
    var star = e.target.closest(".star-opt");
    if (!star) return;
    selectedReviewRating = Number(star.dataset.rating);
    var stars = starPicker.querySelectorAll(".star-opt");
    stars.forEach(function (s) {
      var r = Number(s.dataset.rating);
      s.classList.toggle("active", r <= selectedReviewRating);
    });
  };

  reviewForm.onsubmit = async function (e) {
    e.preventDefault();
    if (!currentUser) {
      showToast("Vui lòng đăng nhập để gửi đánh giá!", true);
      openAuthModal("login");
      return;
    }

    var comment = $("reviewComment").value.trim();
    if (!comment) {
      showToast("Vui lòng viết cảm nhận trước khi gửi!", true);
      $("reviewComment").focus();
      return;
    }

    try {
      await apiCall("/reviews", "POST", {
        recipeId: recipeId,
        rating: selectedReviewRating,
        comment: comment
      });
      var response = await apiCall("/reviews/recipe/" + recipeId);
      reviews = response.reviews;
      renderDetail();
      showToast("Cảm ơn bạn đã gửi đánh giá! ⭐");
    } catch (err) {
      showToast("Không thể gửi đánh giá: " + err.message, true);
    }
  };
}

// ================== GỢI Ý NGẪU NHIÊN ==================
async function randomRecipe() {
  var results = $("randomResults");
  if (results) {
    results.innerHTML = "";
    results.classList.add("hidden");
  }
  openModal("randomModal");
}

function renderRandomSuggestions(suggestions) {
  var results = $("randomResults");
  if (!results) return;

  if (!suggestions.length) {
    results.innerHTML = '<p class="random-results-message">Không có món nào khớp đủ điều kiện. Hãy thử nới bộ lọc nhé.</p>';
    results.classList.remove("hidden");
    return;
  }

  var message = suggestions.length < 3
    ? "Tìm thấy " + suggestions.length + "/3 món phù hợp với điều kiện."
    : "3 món ngẫu nhiên phù hợp với điều kiện của bạn:";
  var cards = suggestions.map(function (recipe) {
    return '<article class="random-result-card">' +
      "<h3>" + escapeHtml(displayRecipeName(recipe.name)) + "</h3>" +
      '<p class="random-result-meta">' +
        "<span>" + escapeHtml(recipe.category) + "</span>" +
        "<span>" + escapeHtml(recipe.level) + "</span>" +
        "<span>⏱ " + escapeHtml(recipe.time) + " phút</span>" +
      "</p>" +
      '<button type="button" class="btn btn-primary" data-random-recipe-id="' +
        Number(recipe.id) + '">Xem công thức</button>' +
    "</article>";
  }).join("");

  results.innerHTML = '<p class="random-results-message">' + message + "</p>" +
    '<div class="random-result-list">' + cards + "</div>";
  results.classList.remove("hidden");
}

async function submitRandomRecipe(e) {
  e.preventDefault();
  try {
    var params = new URLSearchParams();
    var category = $("randomCategory").value;
    var level = $("randomLevel").value;
    var maxTime = $("randomTime").value;
    if (category) params.set("category", category);
    if (level) params.set("level", level);
    if (maxTime) params.set("maxTime", maxTime);
    params.set("count", "3");

    var suffix = params.toString() ? "?" + params.toString() : "";
    var response = await apiCall("/recipes/random" + suffix);
    renderRandomSuggestions(response.recipes);
  } catch (err) {
    showToast(err.message, true);
  }
}

// ================== QUẢN LÝ TÀI KHOẢN (AUTH) ==================
async function loadCurrentUser() {
  if (!getToken()) {
    saveCurrentUser(null);
    return;
  }

  try {
    var response = await apiCall("/auth/me");
    saveCurrentUser(response.user);
  } catch (err) {
    if (err.status === 401 || err.status === 403) {
      setToken("");
      saveCurrentUser(null);
      showToast("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.", true);
      return;
    }
    throw err;
  }
}

function saveCurrentUser(user) {
  currentUser = user;
  if (user) {
    localStorage.setItem(CURRENT_USER_KEY, JSON.stringify(user));
  } else {
    localStorage.removeItem(CURRENT_USER_KEY);
  }
}

function updateAuthUI() {
  var btnOpenAuth = $("btnOpenAuth");
  var userProfile = $("userProfile");
  var userNameDisplay = $("userNameDisplay");
  var btnAdminUsers = $("btnAdminUsers");

  if (currentUser) {
    if (btnOpenAuth) btnOpenAuth.classList.add("hidden");
    if (userProfile) userProfile.classList.remove("hidden");
    if (userNameDisplay) {
      var avatar = currentUser.avatar || "👤";
      var username = currentUser.username ? "@" + currentUser.username : (currentUser.fullName || "Người dùng");
      userNameDisplay.textContent = avatar + " " + username;
      userNameDisplay.title = currentUser.fullName ? currentUser.fullName + " (" + username + ")" : username;
    }
    // Nút quản lý người dùng chỉ dành cho Admin
    if (btnAdminUsers) {
      if (currentUser.role === "admin") {
        btnAdminUsers.classList.remove("hidden");
      } else {
        btnAdminUsers.classList.add("hidden");
      }
    }
  } else {
    if (btnOpenAuth) btnOpenAuth.classList.remove("hidden");
    if (userProfile) userProfile.classList.add("hidden");
    if (btnAdminUsers) btnAdminUsers.classList.add("hidden");
  }
}

function clearAuthErrors() {
  var authFields = [
    ["loginUsername", "errLoginUsername"],
    ["loginPassword", "errLoginPassword"],
    ["regFullName", "errRegFullName"],
    ["regUsername", "errRegUsername"],
    ["regPassword", "errRegPassword"],
    ["regConfirmPassword", "errRegConfirmPassword"],
    ["regHeight", "errRegHeight"],
    ["regWeight", "errRegWeight"]
  ];
  authFields.forEach(function (f) {
    if ($(f[0]) && $(f[1])) {
      setError(f[0], f[1], "");
    }
  });
}

function switchAuthTab(tab) {
  clearAuthErrors();
  if (tab === "login") {
    $("tabLogin").classList.add("active");
    $("tabRegister").classList.remove("active");
    $("loginForm").classList.remove("hidden");
    $("registerForm").classList.add("hidden");
    $("loginUsername").focus();
  } else {
    $("tabLogin").classList.remove("active");
    $("tabRegister").classList.add("active");
    $("loginForm").classList.add("hidden");
    $("registerForm").classList.remove("hidden");
    $("regFullName").focus();
  }
}

function openAuthModal(tab) {
  $("loginForm").reset();
  $("registerForm").reset();
  clearAuthErrors();
  switchAuthTab(tab || "login");
  openModal("authModal");
}

async function handleLogin(e) {
  e.preventDefault();
  clearAuthErrors();

  var username = $("loginUsername").value.trim();
  var password = $("loginPassword").value;
  var ok = true;

  if (!username) {
    setError("loginUsername", "errLoginUsername", "Vui lòng nhập tên đăng nhập.");
    ok = false;
  }

  if (!password) {
    setError("loginPassword", "errLoginPassword", "Vui lòng nhập mật khẩu.");
    ok = false;
  }

  if (!ok) return;

  var res;
  try {
    res = await apiCall("/auth/login", "POST", { username: username, password: password });
  } catch (err) {
    setError("loginPassword", "errLoginPassword", err.message);
    showToast(err.message, true);
    return;
  }

  setToken(res.token);
  saveCurrentUser(res.user);
  updateAuthUI();
  closeModal("authModal");
  showToast("Đăng nhập thành công! Chào bạn, " + (res.user.fullName || res.user.username) + " 👋");
  loadData().catch(function (err) {
    showToast("Đăng nhập thành công nhưng không tải được công thức: " + err.message, true);
  });
}

async function handleRegister(e) {
  e.preventDefault();
  clearAuthErrors();

  var fullName = $("regFullName").value.trim();
  var username = $("regUsername").value.trim();
  var password = $("regPassword").value;
  var confirmPassword = $("regConfirmPassword").value;
  var heightCm = Number($("regHeight").value);
  var weightKg = Number($("regWeight").value);
  var ok = true;

  if (!fullName) {
    setError("regFullName", "errRegFullName", "Vui lòng nhập họ và tên.");
    ok = false;
  } else if (fullName.length < 2) {
    setError("regFullName", "errRegFullName", "Họ và tên tối thiểu 2 ký tự.");
    ok = false;
  }

  if (!username) {
    setError("regUsername", "errRegUsername", "Vui lòng nhập tên đăng nhập.");
    ok = false;
  } else if (username.length < 3) {
    setError("regUsername", "errRegUsername", "Tên đăng nhập phải có ít nhất 3 ký tự.");
    ok = false;
  } else if (!/^[a-zA-Z0-9_]+$/.test(username)) {
    setError("regUsername", "errRegUsername", "Tên đăng nhập chỉ gồm chữ, số và dấu gạch dưới.");
    ok = false;
  }

  if (!password) {
    setError("regPassword", "errRegPassword", "Vui lòng nhập mật khẩu.");
    ok = false;
  } else if (password.length < 6) {
    setError("regPassword", "errRegPassword", "Mật khẩu phải có ít nhất 6 ký tự.");
    ok = false;
  }

  if (!confirmPassword) {
    setError("regConfirmPassword", "errRegConfirmPassword", "Vui lòng xác nhận mật khẩu.");
    ok = false;
  } else if (password !== confirmPassword) {
    setError("regConfirmPassword", "errRegConfirmPassword", "Mật khẩu xác nhận không khớp.");
    ok = false;
  }
  if (!$("regHeight").value || !Number.isInteger(heightCm) || heightCm < 100 || heightCm > 250) {
    setError("regHeight", "errRegHeight", "Chiều cao phải từ 100 đến 250 cm.");
    ok = false;
  }
  if (!$("regWeight").value || !Number.isFinite(weightKg) || weightKg < 25 || weightKg > 300) {
    setError("regWeight", "errRegWeight", "Cân nặng phải từ 25 đến 300 kg.");
    ok = false;
  }

  if (!ok) return;

  var res;
  try {
    res = await apiCall("/auth/register", "POST", {
      fullName: fullName,
      username: username,
      password: password,
      heightCm: heightCm,
      weightKg: weightKg
    });
  } catch (err) {
    setError("regUsername", "errRegUsername", err.message);
    showToast(err.message, true);
    return;
  }

  setToken(res.token);
  saveCurrentUser(res.user);
  updateAuthUI();
  closeModal("authModal");
  showToast("Đăng ký thành công! Chào mừng " + res.user.fullName + " 🎉");
  loadData().catch(function (err) {
    showToast("Đăng ký thành công nhưng không tải được công thức: " + err.message, true);
  });
}

function handleLogout() {
  if (!confirm("Bạn có chắc chắn muốn đăng xuất?")) return;
  setToken("");
  saveCurrentUser(null);
  updateAuthUI();
  showToast("Đã đăng xuất tài khoản.");
}

// ================== QUẢN LÝ THÔNG TIN CÁ NHÂN (PROFILE) ==================
function clearProfileErrors() {
  var fields = [
    ["editFullName", "errEditFullName"],
    ["editEmail", "errEditEmail"],
    ["editPhone", "errEditPhone"],
    ["editBio", "errEditBio"],
    ["editHeight", "errEditHeight"],
    ["editWeight", "errEditWeight"],
    ["currentPassword", "errCurrentPassword"],
    ["newPassword", "errNewPassword"],
    ["confirmNewPassword", "errConfirmNewPassword"]
  ];
  fields.forEach(function (f) {
    if ($(f[0]) && $(f[1])) {
      setError(f[0], f[1], "");
    }
  });
}

function switchProfileTab(tab) {
  clearProfileErrors();
  var box = document.querySelector(".profile-box");
  var tabInfo = $("tabProfileInfo");
  var tabPass = $("tabProfilePassword");
  var paneInfo = $("profileInfoForm");
  var panePass = $("profilePasswordForm");
  var paneAdmin = $("profileAdminPane");

  tabInfo.classList.remove("active");
  tabPass.classList.remove("active");
  paneInfo.classList.add("hidden");
  panePass.classList.add("hidden");
  if (paneAdmin) paneAdmin.classList.add("hidden");

  if (tab === "info") {
    tabInfo.classList.add("active");
    if (paneAdmin && currentUser && currentUser.role === "admin") {
      paneInfo.classList.add("hidden");
      paneAdmin.classList.remove("hidden");
      if (box) box.classList.add("admin-mode");
      reloadAdminUsers().catch(function (err) {
        showToast("Không thể tải danh sách người dùng: " + err.message, true);
      });
    } else {
      paneInfo.classList.remove("hidden");
      if (box) box.classList.remove("admin-mode");
    }
    $("editFullName").focus();
  } else if (tab === "password") {
    tabPass.classList.add("active");
    panePass.classList.remove("hidden");
    if (box) box.classList.remove("admin-mode");
    $("currentPassword").focus();
  }
}

function setAvatarSelection(avatar) {
  var current = avatar || "👤";
  $("editAvatar").value = current;
  $("profileAvatarDisplay").textContent = current;
  var buttons = document.querySelectorAll("#avatarPicker .avatar-opt");
  buttons.forEach(function (btn) {
    btn.classList.toggle("active", btn.dataset.avatar === current);
  });
}

function updateProfileBmi() {
  var heightCm = Number($("editHeight").value);
  var weightKg = Number($("editWeight").value);
  var value = $("profileBmiValue");
  var status = $("profileBmiStatus");
  if (!value || !status) return;
  if (!heightCm || !weightKg) {
    value.textContent = "--";
    status.textContent = "Nhập chiều cao và cân nặng";
    status.className = "bmi-status";
    return;
  }
  var bmi = weightKg / Math.pow(heightCm / 100, 2);
  var label = "";
  var className = "bmi-status";
  if (bmi < 18.5) {
    label = "Thiếu cân";
    className += " bmi-under";
  } else if (bmi < 25) {
    label = "Bình thường";
    className += " bmi-normal";
  } else if (bmi < 30) {
    label = "Thừa cân";
    className += " bmi-over";
  } else {
    label = "Béo phì";
    className += " bmi-obese";
  }
  value.textContent = bmi.toFixed(1);
  status.textContent = label;
  status.className = className;
}

async function openProfileModal() {
  if (!currentUser) {
    showToast("Vui lòng đăng nhập để xem thông tin!", true);
    openAuthModal("login");
    return;
  }

  var user;
  var recipeCount;
  try {
    var responses = await Promise.all([
      apiCall("/auth/me"),
      apiCall("/recipes/mine")
    ]);
    user = responses[0].user;
    recipeCount = responses[1].total;
    saveCurrentUser(user);
  } catch (err) {
    showToast("Không thể tải thông tin tài khoản: " + err.message, true);
    return;
  }

  clearProfileErrors();
  switchProfileTab("info");

  // Hiển thị thông tin tổng quan
  $("profileFullNameDisplay").textContent = user.fullName || user.username;
  $("profileUsernameDisplay").textContent = "@" + user.username;

  // Format ngày tham gia
  var joinDateStr = "Hôm nay";
  if (user.createdAt) {
    try {
      var d = new Date(user.createdAt);
      joinDateStr = d.toLocaleDateString("vi-VN");
    } catch (e) {}
  }
  $("profileJoinDate").textContent = "📅 Tham gia: " + joinDateStr;

  // Thống kê số công thức đã tạo
  $("profileRecipeCount").textContent = "🍳 " + recipeCount + " công thức";

  // Điền dữ liệu vào form thông tin
  setAvatarSelection(user.avatar || "👤");
  $("editUsername").value = user.username;
  $("editFullName").value = user.fullName || "";
  $("editEmail").value = user.email || "";
  $("editPhone").value = user.phone || "";
  $("editBio").value = user.bio || "";
  $("editHeight").value = user.heightCm || "";
  $("editWeight").value = user.weightKg || "";
  updateProfileBmi();

  // Reset form đổi mật khẩu
  $("profilePasswordForm").reset();

  openModal("profileModal");
}

async function handleUpdateProfile(e) {
  e.preventDefault();
  if (!currentUser) return;

  clearProfileErrors();
  var fullName = $("editFullName").value.trim();
  var email = $("editEmail").value.trim();
  var phone = $("editPhone").value.trim();
  var bio = $("editBio").value.trim();
  var avatar = $("editAvatar").value || "👤";
  var heightCm = Number($("editHeight").value);
  var weightKg = Number($("editWeight").value);
  var ok = true;

  if (!fullName) {
    setError("editFullName", "errEditFullName", "Vui lòng nhập họ và tên.");
    ok = false;
  } else if (fullName.length < 2 || fullName.length > 60) {
    setError("editFullName", "errEditFullName", "Họ và tên phải từ 2 đến 60 ký tự.");
    ok = false;
  }

  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    setError("editEmail", "errEditEmail", "Địa chỉ email không đúng định dạng.");
    ok = false;
  }

  if (phone && !/^[0-9]{9,11}$/.test(phone)) {
    setError("editPhone", "errEditPhone", "Số điện thoại gồm 9 - 11 chữ số.");
    ok = false;
  }
  if (!$("editHeight").value || !Number.isInteger(heightCm) || heightCm < 100 || heightCm > 250) {
    setError("editHeight", "errEditHeight", "Chiều cao phải từ 100 đến 250 cm.");
    ok = false;
  }
  if (!$("editWeight").value || !Number.isFinite(weightKg) || weightKg < 25 || weightKg > 300) {
    setError("editWeight", "errEditWeight", "Cân nặng phải từ 25 đến 300 kg.");
    ok = false;
  }

  if (!ok) return;

  var response;
  try {
    response = await apiCall("/auth/profile", "PUT", {
      fullName: fullName,
      email: email,
      phone: phone,
      bio: bio,
      avatar: avatar,
      heightCm: heightCm,
      weightKg: weightKg
    });
  } catch (err) {
    showToast("Lỗi cập nhật: " + err.message, true);
    return;
  }

  if (response.token) setToken(response.token);
  saveCurrentUser(response.user);
  updateAuthUI();
  closeModal("profileModal");
  showToast("Cập nhật thông tin cá nhân thành công! ✨");
  loadData().catch(function (err) {
    showToast("Đã cập nhật hồ sơ nhưng không tải lại được công thức: " + err.message, true);
  });
}

async function handleChangePassword(e) {
  e.preventDefault();
  if (!currentUser) return;

  clearProfileErrors();
  var currentPassword = $("currentPassword").value;
  var newPassword = $("newPassword").value;
  var confirmNewPassword = $("confirmNewPassword").value;
  var ok = true;

  if (!currentPassword) {
    setError("currentPassword", "errCurrentPassword", "Vui lòng nhập mật khẩu hiện tại.");
    ok = false;
  }

  if (!newPassword) {
    setError("newPassword", "errNewPassword", "Vui lòng nhập mật khẩu mới.");
    ok = false;
  } else if (newPassword.length < 6) {
    setError("newPassword", "errNewPassword", "Mật khẩu mới phải từ 6 ký tự trở lên.");
    ok = false;
  } else if (newPassword === currentPassword) {
    setError("newPassword", "errNewPassword", "Mật khẩu mới không được trùng với mật khẩu cũ.");
    ok = false;
  }

  if (!confirmNewPassword) {
    setError("confirmNewPassword", "errConfirmNewPassword", "Vui lòng xác nhận mật khẩu mới.");
    ok = false;
  } else if (newPassword !== confirmNewPassword) {
    setError("confirmNewPassword", "errConfirmNewPassword", "Xác nhận mật khẩu mới không khớp.");
    ok = false;
  }

  if (!ok) return;

  try {
    await apiCall("/auth/change-password", "PUT", {
      currentPassword: currentPassword,
      newPassword: newPassword
    });
    $("profilePasswordForm").reset();
    closeModal("profileModal");
    showToast("Đổi mật khẩu thành công! 🔒");
  } catch (err) {
    setError("currentPassword", "errCurrentPassword", err.message);
  }
}

// Sự kiện tài khoản & Thông tin cá nhân
$("btnOpenAuth").addEventListener("click", function () {
  openAuthModal("login");
});
$("btnOpenProfile").addEventListener("click", openProfileModal);
$("btnLogout").addEventListener("click", handleLogout);

$("tabLogin").addEventListener("click", function () {
  switchAuthTab("login");
});
$("tabRegister").addEventListener("click", function () {
  switchAuthTab("register");
});
$("linkToRegister").addEventListener("click", function (e) {
  e.preventDefault();
  switchAuthTab("register");
});
$("linkToLogin").addEventListener("click", function (e) {
  e.preventDefault();
  switchAuthTab("login");
});
$("loginForm").addEventListener("submit", handleLogin);
$("registerForm").addEventListener("submit", handleRegister);

// Sự kiện trang cá nhân (Profile)
$("tabProfileInfo").addEventListener("click", function () {
  switchProfileTab("info");
});
$("tabProfilePassword").addEventListener("click", function () {
  switchProfileTab("password");
});
$("profileInfoForm").addEventListener("submit", handleUpdateProfile);
$("profilePasswordForm").addEventListener("submit", handleChangePassword);
if ($("editHeight")) $("editHeight").addEventListener("input", updateProfileBmi);
if ($("editWeight")) $("editWeight").addEventListener("input", updateProfileBmi);

$("avatarPicker").addEventListener("click", function (e) {
  var btn = e.target.closest(".avatar-opt");
  if (!btn) return;
  setAvatarSelection(btn.dataset.avatar);
});

// ================== QUẢN LÝ NGƯỜI DÙNG (DÀNH CHO ADMIN) ==================
async function reloadAdminUsers() {
  var response = await apiCall("/users");
  adminUsers = response.users;
  renderAdminUsers();
}

// openAdminUserModal: now handled via profile modal tab (switchProfileTab("admin"))

function renderAdminUsers() {
  var users = adminUsers;
  var keyword = $("adminSearchInput").value.trim().toLowerCase();
  var roleFilter = $("adminRoleFilter").value;
  var statusFilter = $("adminStatusFilter").value;

  var total = users.length;
  var adminCount = 0;
  var activeCount = 0;
  var blockedCount = 0;

  users.forEach(function (u) {
    if (u.role === "admin") adminCount++;
    if (u.status === "blocked") blockedCount++;
    else activeCount++;
  });

  $("adminStatTotal").textContent = total;
  $("adminStatAdmin").textContent = adminCount;
  $("adminStatActive").textContent = activeCount;
  $("adminStatBlocked").textContent = blockedCount;

  // Lọc theo từ khóa, vai trò và trạng thái
  var filtered = users.filter(function (u) {
    var text = ((u.fullName || "") + " " + (u.username || "") + " " + (u.email || "")).toLowerCase();
    if (keyword && text.indexOf(keyword) === -1) return false;
    if (roleFilter && u.role !== roleFilter) return false;
    if (statusFilter && (u.status || "active") !== statusFilter) return false;
    return true;
  });

  var html = "";
  filtered.forEach(function (u, index) {
    var isSelf = currentUser && currentUser.id === u.id;
    var isUserAdmin = u.role === "admin";
    var isBlocked = u.status === "blocked";

    var roleBadge = isUserAdmin
      ? '<span class="badge-tag badge-role-admin">Quản trị viên</span>'
      : '<span class="badge-tag badge-role-user">Thành viên</span>';

    var statusBadge = isBlocked
      ? '<span class="badge-tag badge-status-blocked">Đã khóa</span>'
      : '<span class="badge-tag badge-status-active">Hoạt động</span>';

    var contactInfo = [];
    if (u.email) contactInfo.push("✉️ " + escapeHtml(u.email));
    if (u.phone) contactInfo.push("📞 " + escapeHtml(u.phone));
    var contactHtml = contactInfo.length > 0 ? contactInfo.join("<br>") : '<span style="color:var(--muted)">Chưa cập nhật</span>';

    var joinDate = "Mới đây";
    if (u.createdAt) {
      try {
        joinDate = new Date(u.createdAt).toLocaleDateString("vi-VN");
      } catch (e) {}
    }

    var actionsHtml = "";
    if (isSelf) {
      actionsHtml = '<span style="color:var(--muted); font-size:12px; font-weight:500">(Tài khoản hiện tại)</span>';
    } else {
      // Nút Khóa / Mở khóa
      if (isBlocked) {
        actionsHtml += '<button class="btn-tbl btn-tbl-success" data-action="toggle-status" data-id="' + u.id + '" title="Mở khóa tài khoản">🔓 Mở khóa</button>';
      } else {
        actionsHtml += '<button class="btn-tbl btn-tbl-warn" data-action="toggle-status" data-id="' + u.id + '" title="Khóa không cho đăng nhập">🔒 Khóa</button>';
      }

      // Nút Đổi vai trò
      if (isUserAdmin) {
        actionsHtml += '<button class="btn-tbl" data-action="toggle-role" data-id="' + u.id + '" title="Hạ quyền xuống Thành viên">Hạ quyền</button>';
      } else {
        actionsHtml += '<button class="btn-tbl" data-action="toggle-role" data-id="' + u.id + '" title="Nâng quyền lên Quản trị viên">Nâng Admin</button>';
      }

      // Nút Đặt lại mật khẩu
      actionsHtml += '<button class="btn-tbl" data-action="reset-pass" data-id="' + u.id + '" title="Đặt lại mật khẩu về mặc định 123456">Reset MK</button>';

      // Nút Xóa tài khoản
      actionsHtml += '<button class="btn-tbl btn-tbl-danger" data-action="delete-user" data-id="' + u.id + '" title="Xóa tài khoản này">🗑️ Xóa</button>';
    }

    html +=
      "<tr>" +
        "<td>" + (index + 1) + "</td>" +
        "<td>" +
          '<div class="user-cell">' +
            '<div class="user-avatar-small">' + (u.avatar || "👤") + "</div>" +
            "<div>" +
              '<div class="user-name-title">' + escapeHtml(u.fullName || u.username) + "</div>" +
              '<div style="font-size:11px;color:var(--muted)">ID: ' + u.id + "</div>" +
            "</div>" +
          "</div>" +
        "</td>" +
        "<td><b>@" + escapeHtml(u.username) + "</b></td>" +
        "<td>" + contactHtml + "</td>" +
        "<td>" + joinDate + "</td>" +
        "<td>" + roleBadge + "</td>" +
        "<td>" + statusBadge + "</td>" +
        "<td><div class=\"tbl-actions\">" + actionsHtml + "</div></td>" +
      "</tr>";
  });

  $("adminUserTableBody").innerHTML = html;
  $("adminUserEmpty").classList.toggle("hidden", filtered.length > 0);
}

async function handleAdminUserAction(e) {
  var btn = e.target.closest("button");
  if (!btn) return;
  var action = btn.dataset.action;
  var id = Number(btn.dataset.id);
  if (!action || !id) return;

  var target = adminUsers.find(function (user) { return user.id === id; });

  if (!target) {
    showToast("Không tìm thấy người dùng!", true);
    return;
  }

  if (currentUser && currentUser.id === target.id) {
    showToast("Không thể thực hiện thao tác trên chính tài khoản của bạn!", true);
    return;
  }

  var response;
  try {
    if (action === "toggle-status") {
      response = await apiCall("/users/" + id + "/status", "PATCH");
    } else if (action === "toggle-role") {
      response = await apiCall("/users/" + id + "/role", "PATCH");
    } else if (action === "reset-pass") {
      if (!confirm("Bạn có chắc muốn đặt lại mật khẩu của @" + target.username + " về '123456'?")) return;
      response = await apiCall("/users/" + id + "/reset-password", "POST");
    } else if (action === "delete-user") {
      if (!confirm("Bạn có chắc chắn muốn xóa vĩnh viễn tài khoản @" + target.username + "?\nCác công thức của người dùng này vẫn sẽ được giữ lại.")) return;
      response = await apiCall("/users/" + id, "DELETE");
    } else {
      return;
    }
  } catch (err) {
    showToast("Không thể cập nhật người dùng: " + err.message, true);
    return;
  }

  showToast(response.message);
  try {
    await reloadAdminUsers();
  } catch (err) {
    showToast("Thao tác đã hoàn tất nhưng không làm mới được danh sách: " + err.message, true);
  }
}

// Sự kiện Quản trị người dùng (Admin) - tích hợp vào profile modal tab 3
$("adminSearchInput").addEventListener("input", renderAdminUsers);
$("adminRoleFilter").addEventListener("change", renderAdminUsers);
$("adminStatusFilter").addEventListener("change", renderAdminUsers);
$("btnAdminResetFilter").addEventListener("click", function () {
  $("adminSearchInput").value = "";
  $("adminRoleFilter").value = "";
  $("adminStatusFilter").value = "";
  renderAdminUsers();
});
$("adminUserTableBody").addEventListener("click", handleAdminUserAction);

// ================== GẮN SỰ KIỆN ==================
function resetFilters() {
  $("searchInput").value = "";
  $("filterCategory").value = "";
  $("filterLevel").value = "";
  $("sortSelect").value = "newest";
  $("favOnly").checked = false;
  if ($("myRecipesOnly")) $("myRecipesOnly").checked = false;
  if ($("savedOnly")) $("savedOnly").checked = false;
  document.querySelectorAll(".nav-link").forEach(function (link) {
    link.classList.remove("active");
  });
  if ($("navHome")) $("navHome").classList.add("active");
  loadData().catch(function (err) {
    showToast("Không thể tải công thức: " + err.message, true);
  });
}

function handleFilterInput() {
  clearTimeout(filterTimer);
  filterTimer = setTimeout(function () {
    loadData().catch(function (err) {
      showToast("Không thể tải công thức: " + err.message, true);
    });
  }, 250);
}

$("btnAdd").addEventListener("click", openAddForm);
$("btnRandom").addEventListener("click", randomRecipe);
$("btnReset").addEventListener("click", resetFilters);
$("recipeForm").addEventListener("submit", handleSubmit);
if ($("randomForm")) $("randomForm").addEventListener("submit", submitRandomRecipe);
if ($("randomResults")) {
  $("randomResults").addEventListener("click", function (event) {
    var button = event.target.closest("[data-random-recipe-id]");
    if (!button) return;

    var recipeId = Number(button.getAttribute("data-random-recipe-id"));
    if (!Number.isInteger(recipeId) || recipeId < 1) {
      showToast("Không xác định được công thức cần mở.", true);
      return;
    }

    closeModal("randomModal");
    openDetail(recipeId);
  });
}

$("searchInput").addEventListener("input", handleFilterInput);
$("filterCategory").addEventListener("change", handleFilterInput);
$("filterLevel").addEventListener("change", handleFilterInput);
$("sortSelect").addEventListener("change", handleFilterInput);
$("favOnly").addEventListener("change", handleFilterInput);

if ($("myRecipesOnly")) {
  $("myRecipesOnly").addEventListener("change", function () {
    if (this.checked && !currentUser) {
      this.checked = false;
      showToast("Vui lòng đăng nhập để xem công thức của bạn!", true);
      openAuthModal("login");
      return;
    }
    if (this.checked && $("savedOnly")) {
      $("savedOnly").checked = false;
    }
    handleFilterInput();
  });
}

if ($("savedOnly")) {
  $("savedOnly").addEventListener("change", function () {
    if (this.checked && !currentUser) {
      this.checked = false;
      showToast("Vui lòng đăng nhập để xem các món đã lưu!", true);
      openAuthModal("login");
      return;
    }
    if (this.checked && $("myRecipesOnly")) {
      $("myRecipesOnly").checked = false;
    }
    handleFilterInput();
  });
}

// Sự kiện thanh điều hướng (Navbar Links)
var navHome = $("navHome");
if (navHome) {
  navHome.addEventListener("click", function (e) {
    document.querySelectorAll(".nav-link").forEach(function (link) {
      link.classList.remove("active");
    });
    navHome.classList.add("active");
    resetFilters();
  });
}

var navMy = $("navMyRecipes");
if (navMy) {
  navMy.addEventListener("click", function (e) {
    e.preventDefault();
    if (!currentUser) {
      showToast("Vui lòng đăng nhập để xem công thức của bạn!", true);
      openAuthModal("login");
      return;
    }
    document.querySelectorAll(".nav-link").forEach(function (link) {
      link.classList.remove("active");
    });
    navMy.classList.add("active");
    if ($("myRecipesOnly")) $("myRecipesOnly").checked = true;
    if ($("savedOnly")) $("savedOnly").checked = false;
    $("favOnly").checked = false;
    $("filterCategory").value = "";
    $("filterLevel").value = "";
    loadData().catch(function (err) {
      showToast("Không thể tải công thức: " + err.message, true);
    });
    $("toolbarSection").scrollIntoView({ behavior: "smooth" });
  });
}

var navSaved = $("navSavedRecipes");
if (navSaved) {
  navSaved.addEventListener("click", function (e) {
    e.preventDefault();
    if (!currentUser) {
      showToast("Vui lòng đăng nhập để xem các món đã lưu!", true);
      openAuthModal("login");
      return;
    }
    document.querySelectorAll(".nav-link").forEach(function (link) {
      link.classList.remove("active");
    });
    navSaved.classList.add("active");
    if ($("savedOnly")) $("savedOnly").checked = true;
    if ($("myRecipesOnly")) $("myRecipesOnly").checked = false;
    $("favOnly").checked = false;
    $("filterCategory").value = "";
    $("filterLevel").value = "";
    loadData().catch(function (err) {
      showToast("Không thể tải danh sách đã lưu: " + err.message, true);
    });
    $("toolbarSection").scrollIntoView({ behavior: "smooth" });
  });
}

// Các nút trên thẻ món ăn (dùng chung 1 sự kiện)
$("recipeList").addEventListener("click", function (e) {
  var btn = e.target.closest("button");
  if (!btn) return;
  var id = Number(btn.dataset.id);
  var action = btn.dataset.action;

  if (action === "view") openDetail(id, btn.dataset.savedCopy === "true");
  if (action === "edit") openEditForm(id);
  if (action === "editSaved") openEditForm(id, true);
  if (action === "delete") deleteRecipe(id);
  if (action === "fav") toggleFavorite(id);
});

// Đánh dấu bước đã làm xong
$("detailContent").addEventListener("click", function (e) {
  if (e.target.tagName === "LI" && e.target.parentElement.id === "stepList") {
    e.target.classList.toggle("done");
  }
});

// ================== THÀNH PHẨM & GÓP Ý (FEEDBACK) ==================
var selectedFbRating = 5;
var selectedFbDishIcon = "🍲";

function openFeedbackModal(activeTab) {
  var select = $("fbRecipeSelect");
  if (select) {
    select.innerHTML =
      '<option value="">-- Chọn món đã có trên web --</option>' +
      '<option value="custom">✨ Món tự sáng tạo / Biến tấu mới</option>';
    recipes.forEach(function (r) {
      var opt = document.createElement("option");
      opt.value = r.id;
      opt.textContent = (ICONS[r.category] || "🍽️") + " " + r.name;
      select.appendChild(opt);
    });
  }

  clearFeedbackErrors();
  switchFeedbackTab(activeTab || "submit");
  openModal("feedbackModal");

  if (activeTab === "community") {
    loadCommunityFeedbacks();
  }
}

function clearFeedbackErrors() {
  var errName = $("errFbRecipeName");
  var errComment = $("errFbComment");
  if (errName) errName.textContent = "";
  if (errComment) errComment.textContent = "";
}

function switchFeedbackTab(tab) {
  var isSubmit = tab === "submit";
  $("tabSubmitFeedback").classList.toggle("active", isSubmit);
  $("tabCommunityFeedback").classList.toggle("active", !isSubmit);
  $("feedbackSubmitPane").classList.toggle("hidden", !isSubmit);
  $("feedbackCommunityPane").classList.toggle("hidden", isSubmit);
  if (!isSubmit) {
    loadCommunityFeedbacks();
  }
}

async function loadCommunityFeedbacks() {
  var container = $("communityFeedbacksContainer");
  if (!container) return;
  container.innerHTML = '<div class="loading-spinner">Đang tải thành phẩm cộng đồng...</div>';

  try {
    var res = await apiCall("/reviews/community");
    var list = res && res.communityReviews ? res.communityReviews : [];

    if (list.length === 0) {
      container.innerHTML =
        '<div style="text-align:center; padding:30px; color:var(--muted);">' +
          '<div style="font-size:36px; margin-bottom:8px;">🍲</div>' +
          '<p>Chưa có thành phẩm nào được chia sẻ. Hãy là người đầu tiên khoe món bạn làm!</p>' +
        '</div>';
      return;
    }

    var html = "";
    list.forEach(function (item) {
      var stars = "★".repeat(item.rating || 5) + "☆".repeat(5 - (item.rating || 5));
      var timeStr = "Mới đây";
      if (item.createdAt) {
        try {
          timeStr = new Date(item.createdAt).toLocaleDateString("vi-VN");
        } catch (e) {}
      }

      var recipeInfo = item.recipe || findRecipe(item.recipeId);
      var recipePreviewHtml = "";
      var cardActionsHtml = "";

      if (recipeInfo) {
        var ings = recipeInfo.ingredients || [];
        var steps = recipeInfo.steps || [];

        var topIngsHtml = ings.slice(0, 3).map(function (ing) {
          return "<li>" + escapeHtml(ing) + "</li>";
        }).join("");
        if (ings.length > 3) {
          topIngsHtml += "<li>...và " + (ings.length - 3) + " nguyên liệu khác</li>";
        }

        var topStepsHtml = steps.slice(0, 2).map(function (st) {
          return "<li>" + escapeHtml(st) + "</li>";
        }).join("");
        if (steps.length > 2) {
          topStepsHtml += "<li>...xem tiếp trong công thức đầy đủ</li>";
        }

        recipePreviewHtml =
          '<div class="community-recipe-preview">' +
            '<div class="community-recipe-meta">' +
              '<span>⏱ ' + (recipeInfo.time || 30) + ' phút</span>' +
              '<span>👥 ' + (recipeInfo.servings || 4) + ' người ăn</span>' +
              '<span>🔥 ' + (recipeInfo.calories || 0) + ' calo/phần</span>' +
              '<span>📊 ' + (recipeInfo.level || "Dễ") + '</span>' +
            '</div>' +
            '<h5>🧂 Thành phần nguyên liệu:</h5>' +
            '<ul>' + topIngsHtml + '</ul>' +
            '<h5>👩‍🍳 Cách nấu (Tóm tắt):</h5>' +
            '<ol>' + topStepsHtml + '</ol>' +
          '</div>';

        var isSaved = currentUser && Array.isArray(currentUser.savedRecipeIds) && currentUser.savedRecipeIds.includes(recipeInfo.id);
        cardActionsHtml =
          '<div class="community-card-actions">' +
            '<button type="button" class="btn btn-outline btn-sm btn-open-detail" data-recipe-id="' + recipeInfo.id + '">📖 Xem công thức đầy đủ</button>' +
            '<button type="button" class="btn-save-recipe btn-save-action ' + (isSaved ? 'saved' : '') + '" data-recipe-id="' + recipeInfo.id + '">' +
              (isSaved ? '✅ Đã lưu' : '🔖 Lưu vào "Đã lưu"') +
            '</button>' +
          '</div>';
      }

      html +=
        '<div class="community-card">' +
          '<div class="community-card-top">' +
            '<div class="community-user-info">' +
              '<span class="community-avatar">' + (item.avatar || "👤") + '</span>' +
              '<div>' +
                '<div class="community-name">' + escapeHtml(item.userName || "Khách yêu bếp") + '</div>' +
                '<div class="community-date">📅 ' + timeStr + '</div>' +
              '</div>' +
            '</div>' +
            '<div class="review-stars">' + stars + '</div>' +
          '</div>' +
          '<div class="community-dish-tag">' +
            (item.dishIcon || "🍲") + " " + escapeHtml(displayRecipeName(item.recipeName || "Món ngon tự làm")) +
          '</div>' +
          '<div class="community-comment">' + escapeHtml(item.comment) + '</div>' +
          (item.tips ? (
            '<div class="community-tips">' +
              '<strong>💡 Bí quyết & Mẹo hay:</strong>' +
              escapeHtml(item.tips) +
            '</div>'
          ) : "") +
          recipePreviewHtml +
          cardActionsHtml +
        '</div>';
    });

    container.innerHTML = html;

    container.onclick = function (e) {
      var btnDetail = e.target.closest(".btn-open-detail");
      if (btnDetail) {
        var recId = Number(btnDetail.dataset.recipeId);
        if (recId) {
          closeModal("feedbackModal");
          openDetail(recId);
        }
        return;
      }

      var btnSave = e.target.closest(".btn-save-action");
      if (btnSave) {
        var saveId = Number(btnSave.dataset.recipeId);
        if (saveId) {
          toggleSaveRecipe(saveId);
        }
        return;
      }

    };
  } catch (err) {
    container.innerHTML = '<p class="error" style="text-align:center;">Không thể tải dữ liệu: ' + escapeHtml(err.message) + '</p>';
  }
}

async function toggleSaveRecipe(recipeId) {
  if (!currentUser) {
    showToast("Vui lòng đăng nhập để lưu công thức này vào mục Đã lưu!", true);
    openAuthModal("login");
    return;
  }

  try {
    var res = await apiCall("/recipes/" + recipeId + "/save", "POST");
    if (res && Array.isArray(res.savedRecipeIds)) {
      currentUser.savedRecipeIds = res.savedRecipeIds;
      saveCurrentUser(currentUser);
    }
    showToast(res && res.message ? res.message : "Đã cập nhật mục Đã lưu!");

    if ($("savedOnly") && $("savedOnly").checked) {
      await loadData();
    }

    if (detailRecipe && detailRecipe.id === recipeId) {
      renderDetail();
    }

    var btnCards = document.querySelectorAll('.btn-save-action[data-recipe-id="' + recipeId + '"]');
    var isNowSaved = currentUser.savedRecipeIds && currentUser.savedRecipeIds.includes(recipeId);
    btnCards.forEach(function (btn) {
      btn.classList.toggle("saved", isNowSaved);
      btn.textContent = isNowSaved ? "✅ Đã lưu" : '🔖 Lưu vào "Đã lưu"';
    });
  } catch (err) {
    showToast("Không thể lưu công thức: " + err.message, true);
  }
}

function initFeedbackEvents() {
  var btnFeedback = $("btnFeedback");
  if (btnFeedback) {
    btnFeedback.addEventListener("click", function () {
      openFeedbackModal("submit");
    });
  }

  $("tabSubmitFeedback").addEventListener("click", function () { switchFeedbackTab("submit"); });
  $("tabCommunityFeedback").addEventListener("click", function () { switchFeedbackTab("community"); });
  $("btnRefreshCommunity").addEventListener("click", loadCommunityFeedbacks);

  $("fbRecipeSelect").addEventListener("change", function () {
    var val = this.value;
    if (!val || val === "custom") {
      $("fbRecipeName").value = "";
      $("fbRecipeName").focus();
    } else {
      var r = findRecipe(Number(val));
      if (r) {
        $("fbRecipeName").value = r.name;
        if (ICONS[r.category]) {
          selectedFbDishIcon = ICONS[r.category];
          updateDishIconPicker();
        }
      }
    }
  });

  var iconOpts = document.querySelectorAll("#dishIconPicker .dish-icon-opt");
  iconOpts.forEach(function (opt) {
    opt.addEventListener("click", function () {
      selectedFbDishIcon = this.dataset.icon;
      updateDishIconPicker();
    });
  });

  var starOpts = document.querySelectorAll("#fbStarPicker .star-opt");
  starOpts.forEach(function (opt) {
    opt.addEventListener("click", function () {
      selectedFbRating = Number(this.dataset.rating) || 5;
      starOpts.forEach(function (s) {
        s.classList.toggle("active", Number(s.dataset.rating) <= selectedFbRating);
      });
      $("fbRatingVal").value = selectedFbRating;
    });
  });

  var chkPublish = $("fbPublishAsRecipe");
  if (chkPublish) {
    chkPublish.addEventListener("change", function () {
      $("fbRecipeExtraFields").classList.toggle("hidden", !this.checked);
    });
  }

  $("formFeedback").addEventListener("submit", handleFeedbackSubmit);
}

function updateDishIconPicker() {
  $("fbDishIcon").value = selectedFbDishIcon;
  document.querySelectorAll("#dishIconPicker .dish-icon-opt").forEach(function (opt) {
    opt.classList.toggle("active", opt.dataset.icon === selectedFbDishIcon);
  });
}

async function handleFeedbackSubmit(e) {
  e.preventDefault();
  clearFeedbackErrors();

  var recipeName = $("fbRecipeName").value.trim();
  var comment = $("fbComment").value.trim();
  var tips = $("fbTips").value.trim();
  var recipeIdVal = $("fbRecipeSelect").value;
  var recipeId = (recipeIdVal && recipeIdVal !== "custom") ? Number(recipeIdVal) : null;
  var publishAsRecipe = $("fbPublishAsRecipe").checked;

  var ok = true;
  if (!recipeName) {
    $("errFbRecipeName").textContent = "Vui lòng nhập tên món thành phẩm.";
    ok = false;
  }
  if (!comment) {
    $("errFbComment").textContent = "Vui lòng chia sẻ cảm nhận hoặc lời góp ý của bạn.";
    ok = false;
  }

  if (!ok) return;

  var payload = {
    recipeId: recipeId,
    recipeName: recipeName,
    rating: selectedFbRating,
    dishIcon: selectedFbDishIcon,
    comment: comment,
    tips: tips,
    createAsNewRecipe: publishAsRecipe
  };

  if (publishAsRecipe) {
    var rawIngredients = $("fbIngredients").value.trim();
    var rawSteps = $("fbSteps").value.trim();
    payload.categoryId = Number($("fbCategory").value) || 1;
    payload.time = Number($("fbTime").value) || 30;
    payload.servings = Number($("fbServings").value) || 4;
    payload.ingredients = rawIngredients
      ? rawIngredients.split("\n").map(function(s) { return s.trim(); }).filter(Boolean)
      : ["Nguyên liệu tươi ngon"];
    payload.steps = rawSteps
      ? rawSteps.split("\n").map(function(s) { return s.trim(); }).filter(Boolean)
      : ["Nấu theo công thức bí quyết gia đình."];
  }

  try {
    var res = await apiCall("/reviews/feedback", "POST", payload);
    showToast(res && res.message ? res.message : "Cảm ơn bạn đã chia sẻ thành phẩm! 🎉");

    $("formFeedback").reset();
    $("fbPublishAsRecipe").checked = false;
    $("fbRecipeExtraFields").classList.add("hidden");
    selectedFbRating = 5;
    selectedFbDishIcon = "🍲";
    updateDishIconPicker();

    if (publishAsRecipe) {
      await loadData();
    }

    switchFeedbackTab("community");
  } catch (err) {
    showToast("Không thể gửi feedback: " + err.message, true);
  }
}

// Đóng modal: nút X, nút Hủy, bấm ra ngoài, phím Esc
document.querySelectorAll(".modal").forEach(function (modal) {
  modal.addEventListener("click", function (e) {
    if (e.target === modal || e.target.hasAttribute("data-close")) {
      modal.classList.add("hidden");
    }
  });
});

document.addEventListener("keydown", function (e) {
  if (e.key === "Escape") {
    closeModal("formModal");
    closeModal("detailModal");
    closeModal("authModal");
    closeModal("profileModal");
    closeModal("profileModal");
    closeModal("feedbackModal");
  }
});

// ================== KHỞI ĐỘNG ==================
async function initializeApp() {
  try {
    initFeedbackEvents();
    await loadCurrentUser();
    updateAuthUI();
    await loadData();
  } catch (err) {
    recipes = [];
    totalRecipes = 0;
    render();
    showToast("Không thể kết nối với máy chủ: " + err.message, true);
  }
}

initializeApp();
