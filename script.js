// ── Nav scroll state ──
const nav = document.getElementById('nav');
const backTop = document.getElementById('backTop');

const onScroll = () => {
  const scrolled = window.scrollY > 30;
  nav.classList.toggle('scrolled', scrolled);
  backTop.classList.toggle('visible', window.scrollY > 400);
};
window.addEventListener('scroll', onScroll, { passive: true });

// ── Back to top ──
backTop.addEventListener('click', () => {
  window.scrollTo({ top: 0, behavior: 'smooth' });
});

// ── Scroll reveal ──
const reveals = document.querySelectorAll('.reveal');
const observer = new IntersectionObserver((entries) => {
  entries.forEach(entry => {
    if (entry.isIntersecting) {
      entry.target.classList.add('visible');
      observer.unobserve(entry.target);
    }
  });
}, { threshold: 0.1, rootMargin: '0px 0px -40px 0px' });
reveals.forEach(el => observer.observe(el));

// ── Contact button → modal ──
const modalOverlay = document.getElementById('modalOverlay');
const modalClose = document.getElementById('modalClose');
const ctaBtn = document.getElementById('ctaBtn');
const modalEmail = document.querySelector('.modal-email');
const toast = document.getElementById('toast');
let toastTimer;

function showToast(msg) {
  clearTimeout(toastTimer);
  toast.textContent = msg;
  toast.classList.add('show');
  toastTimer = setTimeout(() => toast.classList.remove('show'), 2500);
}

ctaBtn.addEventListener('click', () => modalOverlay.classList.add('show'));
modalClose.addEventListener('click', () => modalOverlay.classList.remove('show'));
modalOverlay.addEventListener('click', (e) => {
  if (e.target === modalOverlay) modalOverlay.classList.remove('show');
});

// ── Click email to copy ──
modalEmail.addEventListener('click', () => {
  navigator.clipboard?.writeText('1039248322@qq.com').then(() => {
    showToast('邮箱已复制到剪贴板 ✓');
  }).catch(() => {});
});

// ── Hero carousel ──
const slides = document.querySelectorAll('.hero-slide');
const dots = document.querySelectorAll('.hero-dot');
const bgLayers = document.querySelectorAll('.hero-bg');
const prevBtn = document.getElementById('heroPrev');
const nextBtn = document.getElementById('heroNext');
let currentSlide = 0;
let autoTimer;

function goToSlide(index) {
  slides[currentSlide].classList.remove('active');
  dots[currentSlide].classList.remove('active');
  bgLayers[currentSlide].classList.remove('active');
  currentSlide = (index + slides.length) % slides.length;
  slides[currentSlide].classList.add('active');
  dots[currentSlide].classList.add('active');
  bgLayers[currentSlide].classList.add('active');
}

function nextSlide() { goToSlide(currentSlide + 1); }
function prevSlide() { goToSlide(currentSlide - 1); }

function resetAuto() {
  clearInterval(autoTimer);
  autoTimer = setInterval(nextSlide, 6000);
}

prevBtn.addEventListener('click', () => { prevSlide(); resetAuto(); });
nextBtn.addEventListener('click', () => { nextSlide(); resetAuto(); });
dots.forEach(dot => {
  dot.addEventListener('click', () => { goToSlide(Number(dot.dataset.index)); resetAuto(); });
});

autoTimer = setInterval(nextSlide, 6000);

// ── Portfolio items: prevent default for demo links ──
document.querySelectorAll('.portfolio-item').forEach(item => {
  item.addEventListener('click', (e) => {
    e.preventDefault();
    showToast('项目详情页 — 敬请期待');
  });
});

// ── Avatar ──
const navAvatar = document.querySelector('.nav-avatar');
const avatarInput = document.getElementById('avatarInput');
const avatarModalOverlay = document.getElementById('avatarModalOverlay');
const avatarFull = document.getElementById('avatarFull');
const avatarChangeBtn = document.getElementById('avatarChangeBtn');
const avatarModalCloseBtn = document.getElementById('avatarModalClose');

const AVATAR_STORAGE_KEY = 'avatar';
const IS_LOCALHOST = /^https?:$/.test(window.location.protocol);

// ── Shared: apply to both <img> + localStorage ──
function applyAvatar(dataUrl) {
  navAvatar.src = dataUrl;
  avatarFull.src = dataUrl;
  localStorage.setItem(AVATAR_STORAGE_KEY, dataUrl);
}

// ── Page load ──
(function () {
  const saved = localStorage.getItem(AVATAR_STORAGE_KEY);
  if (saved) {
    navAvatar.src = saved;
    avatarFull.src = saved;
  }
})();

// ── Modal open / close ──
navAvatar.addEventListener('click', (e) => {
  e.preventDefault();
  avatarFull.src = navAvatar.src;
  avatarModalOverlay.classList.add('show');
});
avatarModalCloseBtn.addEventListener('click', () => {
  avatarModalOverlay.classList.remove('show');
});
avatarModalOverlay.addEventListener('click', (e) => {
  if (e.target === avatarModalOverlay) avatarModalOverlay.classList.remove('show');
});

// ── "更换头像" ──
let pendingHandle = null; // file:// bridge: click → change

avatarChangeBtn.addEventListener('click', async () => {
  if (IS_LOCALHOST) {
    avatarInput.click();
    return;
  }

  // file:// mode: acquire handle BEFORE file picker (user gesture requirement)
  pendingHandle = await loadHandle();
  if (!pendingHandle && window.showDirectoryPicker) {
    showToast('请选择 my_page1 内的 images 文件夹');
    try {
      pendingHandle = await window.showDirectoryPicker({ mode: 'readwrite' });
      await saveHandle(pendingHandle);
    } catch {
      pendingHandle = null;
    }
  }
  avatarInput.click();
});

// ══════════════════════════════════════════════════════
// HTTP 模式：POST /upload-avatar → 服务端写 images/via.jpg
// ══════════════════════════════════════════════════════
async function uploadViaHTTP(file) {
  const form = new FormData();
  form.append('avatar', file);

  const resp = await fetch('/upload-avatar', { method: 'POST', body: form });
  const result = await resp.json();
  if (!result.ok) {
    throw new Error(result.error || '上传失败');
  }
}

// ══════════════════════════════════════════════════════
// file:// 降级：File System Access API
// ══════════════════════════════════════════════════════
const IDB_NAME = 'avatar-fs';
const IDB_VER = 1;
const HANDLE_KEY = 'images-dir';

function openAvatarDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, IDB_VER);
    req.onupgradeneeded = () => { req.result.createObjectStore('handles'); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function loadHandle() {
  try {
    const db = await openAvatarDB();
    const handle = await new Promise((res, rej) => {
      const tx = db.transaction('handles', 'readonly');
      const r = tx.objectStore('handles').get(HANDLE_KEY);
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    if (!handle) return null;
    const opts = { mode: 'readwrite' };
    if ((await handle.queryPermission(opts)) === 'granted') return handle;
    if ((await handle.requestPermission(opts)) === 'granted') return handle;
    return null;
  } catch { return null; }
}

async function saveHandle(handle) {
  try {
    const db = await openAvatarDB();
    await new Promise((res, rej) => {
      const tx = db.transaction('handles', 'readwrite');
      const r = tx.objectStore('handles').put(handle, HANDLE_KEY);
      r.onsuccess = () => res();
      r.onerror = () => rej(r.error);
    });
  } catch { /* ignore */ }
}

async function writeViaFSAPI(handle, file) {
  const fh = await handle.getFileHandle('via.jpg', { create: true });
  const w = await fh.createWritable();
  await w.write(file);
  await w.close();
}

// ══════════════════════════════════════════════════════
// File selected → dispatch to HTTP or file:// path
// ══════════════════════════════════════════════════════
avatarInput.addEventListener('change', async () => {
  const file = avatarInput.files[0];
  if (!file) return;
  avatarInput.value = '';

  const reader = new FileReader();
  reader.onload = () => applyAvatar(reader.result);
  reader.readAsDataURL(file);

  if (IS_LOCALHOST) {
    // ── HTTP mode: try server, fall back to localStorage ──
    try {
      await uploadViaHTTP(file);
      const bust = '?t=' + Date.now();
      navAvatar.src = 'images/via.jpg' + bust;
      avatarFull.src = 'images/via.jpg' + bust;
      showToast('头像已更换 ✓');
    } catch (err) {
      // Server unreachable (e.g. GitHub Pages) → localStorage already saved by reader.onload
      console.error('Avatar upload error:', err);
      showToast('头像已更换（仅当前浏览器生效）');
    }
  } else {
    // ── file:// mode: use handle obtained in click handler ──
    const handle = pendingHandle;
    pendingHandle = null;

    let wroteToDisk = false;
    if (handle) {
      try {
        await writeViaFSAPI(handle, file);
        wroteToDisk = true;
      } catch (e) {
        console.error('Avatar FS write error:', e);
      }
    }
    showToast(wroteToDisk ? '头像已更换 ✓' : '头像已更换（仅当前浏览器生效）');
  }
});
