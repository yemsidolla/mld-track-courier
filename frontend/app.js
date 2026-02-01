(function () {
  'use strict';

  // Set to backend base URL (e.g. http://localhost:8000) to use API; leave empty for mock (localStorage).
  // When opened from a server (not file://) and empty, same origin is used so Docker/same-host deploy works.
  var API_BASE_URL = '';
  if (!API_BASE_URL && typeof window !== 'undefined' && window.location && window.location.origin && window.location.protocol !== 'file:') {
    API_BASE_URL = window.location.origin;
  }

  var STORAGE_KEY = 'tracking_records';
  var AUTH_KEY = 'tracking_token';
  var AUTH_API_KEY = 'tracking_api_token';
  var USERS_KEY = 'tracking_users';
  var SCHEDULE_KEY = 'tracking_schedule';
  var COLUMNS_KEY = 'tracking_visible_columns';
  var COLUMN_IDS = ['select', 'rowNum', 'batchNumber', 'createdAt', 'lastModifiedAt', 'source', 'file', 'courier', 'tracking', 'arrived', 'arrivalDate', 'receiver', 'notes', 'actions'];
  var DEFAULT_VISIBLE = ['select', 'rowNum', 'batchNumber', 'tracking', 'arrived', 'arrivalDate', 'actions'];
  var selectedRecordIds = {};

  var DEFAULT_CREATED = '2026-01-31T09:55:00.000Z';
  var defaultRecords = [
    { batchNumber: 1, createdAt: DEFAULT_CREATED, lastModifiedAt: DEFAULT_CREATED, file: '2026-01-31 09.55.15.jpg', courier: '顺心捷达 (Shunxin Jieda)', tracking: 'S66383289258', arrived: '已签收', receiver: '广东省广州市白云区百足桥上南路1号安晟创意', notes: '已签收 (Signed for); No date extracted; 广州; Duplicate: also in 2026-01-31 09.55.21.jpg' },
    { batchNumber: 1, createdAt: DEFAULT_CREATED, lastModifiedAt: DEFAULT_CREATED, file: '2026-01-31 09.55.24.jpg', courier: '—', tracking: '—', arrived: '—', receiver: '—', notes: '—' },
    { batchNumber: 1, createdAt: DEFAULT_CREATED, lastModifiedAt: DEFAULT_CREATED, file: '2026-01-31 09.55.29.jpg', courier: '极兔速递 (J&T Express)', tracking: 'JT3146499186390', arrived: '已签收', receiver: '广东省广州市白云区百足桥上南路1号安晟创意', notes: '已签收 (Signed for); No date extracted; 广州, 仓库, 中转仓库' },
    { batchNumber: 1, createdAt: DEFAULT_CREATED, lastModifiedAt: DEFAULT_CREATED, file: 'photo_2026-01-31 09.55.33.jpeg', courier: '申通快递 (STO)', tracking: '773397180089654', arrived: '已签收', receiver: '广东省广州市白云区朝阳石门鸦岗中路85号', notes: '已签收 (Signed for); No date extracted; 广州, 仓库' },
    { batchNumber: 1, createdAt: DEFAULT_CREATED, lastModifiedAt: DEFAULT_CREATED, file: 'photo_2026-01-31 09.55.36.jpeg', courier: '申通快递 (STO)', tracking: '773399226266095', arrived: '已签收', receiver: '广东省佛山市南海区里水镇陆运广东新材料基', notes: '已签收 (Signed for); No date extracted; 佛山市, 仓库, CE仓库' },
    { batchNumber: 1, createdAt: DEFAULT_CREATED, lastModifiedAt: DEFAULT_CREATED, file: 'photo_2026-01-31 09.55.37.jpeg', courier: '韵达快递 (Yunda)', tracking: '965980280', arrived: '已签收', receiver: '广东省广州市白云区朝阳石门鸦岗中路85号', notes: '已签收 (Signed for); No date extracted; 广州' },
    { batchNumber: 1, createdAt: DEFAULT_CREATED, lastModifiedAt: DEFAULT_CREATED, file: 'photo_2026-01-31 09.55.39.jpeg', courier: '申通快递 (STO)', tracking: '773401938965337', arrived: '已签收', receiver: '广东省广州市白云区朝阳石门鸦岗中路85号', notes: '已签收 (Signed for); No date extracted; 广州' },
    { batchNumber: 1, createdAt: DEFAULT_CREATED, lastModifiedAt: DEFAULT_CREATED, file: 'photo_2026-01-31 09.55.40.jpeg', courier: '圆通速递 (YTO)', tracking: 'YT7598453678922', arrived: '已签收', receiver: '广东省广州市白云区朝阳石门鸦岗中路85号', notes: '已签收 (Signed for); No date extracted; 广州' },
    { batchNumber: 1, createdAt: DEFAULT_CREATED, lastModifiedAt: DEFAULT_CREATED, file: 'photo_2026-01-31 09.55.42.jpeg', courier: '申通快递 (STO)', tracking: '773401938965349', arrived: '已签收', receiver: '广东省广州市白云区朝阳石门鸦岗中路85号', notes: '已签收 (Signed for); No date extracted; 广州' },
    { batchNumber: 1, createdAt: DEFAULT_CREATED, lastModifiedAt: DEFAULT_CREATED, file: 'photo_2026-01-31 09.55.43.jpeg', courier: '顺心捷达 (Shunxin Jieda)', tracking: 'S66417211040', arrived: '已签收', receiver: '广东省广州市白云区朝阳石门鸦岗中路85号', notes: '已签收 (Signed for); No date extracted; 广州' },
    { batchNumber: 1, createdAt: DEFAULT_CREATED, lastModifiedAt: DEFAULT_CREATED, file: 'photo_2026-01-31 09.55.44.jpeg', courier: '韵达快递 (Yunda)', tracking: '435009222896741', arrived: '已签收', receiver: '广东省广州市白云区朝阳石门鸦岗中路85号', notes: '已签收 (Signed for); No date extracted; 广州, 公司收发室' },
    { batchNumber: 1, createdAt: DEFAULT_CREATED, lastModifiedAt: DEFAULT_CREATED, file: 'photo_2026-01-31 09.55.46.jpeg', courier: '圆通速递 (YTO)', tracking: 'YT7599884415784', arrived: '已签收', receiver: '广东省广州市白云区朝阳石门鸦岗中路85号', notes: '已签收 (Signed for); No date extracted; 广州, 中路103号仓' },
    { batchNumber: 1, createdAt: DEFAULT_CREATED, lastModifiedAt: DEFAULT_CREATED, file: 'photo_2026-01-31 09.55.47.jpeg', courier: '顺心捷达 (Shunxin Jieda)', tracking: 'S35330321853', arrived: '01-30 16:46', receiver: '广东省广州市白云区朝阳石门鸦岗中路85号', notes: '已签收 (Signed for) (yesterday); 广州', bold: true },
    { batchNumber: 1, createdAt: DEFAULT_CREATED, lastModifiedAt: DEFAULT_CREATED, file: 'photo_2026-01-31 09.55.48.jpeg', courier: '中通快递 (ZTO)', tracking: '78978492423435', arrived: '01-31 05:18', receiver: '广东省广州市白云区朝阳石门鸦岗中路85号', notes: '运输中 (In transit) (today); 广州', bold: true },
    { batchNumber: 1, createdAt: DEFAULT_CREATED, lastModifiedAt: DEFAULT_CREATED, file: 'photo_2026-01-31 09.55.51.jpeg', courier: '中通快递 (ZTO)', tracking: '78977438599463', arrived: '已签收', receiver: '广东省广州市白云区朝阳石门鸦岗中路85号（丰成仓储园直入最左手边直上（诚信C仓）MR.DOLLA', notes: '已签收 (Signed for); No date extracted; 广州, 公司收发室, 公司收发室门口' },
    { batchNumber: 1, createdAt: DEFAULT_CREATED, lastModifiedAt: DEFAULT_CREATED, file: 'photo_2026-01-31 09.55.52.jpeg', courier: '中通快递 (ZTO)', tracking: '78973919379166', arrived: '已签收', receiver: '—', notes: '已签收 (Signed for); No date extracted; 公司收发室' },
    { batchNumber: 1, createdAt: DEFAULT_CREATED, lastModifiedAt: DEFAULT_CREATED, file: 'photo_2026-01-31 09.55.53.jpeg', courier: '申通快递 (STO)', tracking: '773401053839180', arrived: '已签收', receiver: '东省广州市白云区朝阳鸦岗中路85号（丰成仓储园直最左边直上（诚信C仓）MR.DOLLA', notes: '已签收 (Signed for); No date extracted; 广州, 朋友或同事' }
  ];

  var sampleRecords = loadRecords();
  var scheduledItems = loadSchedule();
  var pendingFiles = null;
  var pendingScheduleFileList = null;
  var pendingPreviewUrls = [];
  var filterText = '';
  var columnFilters = {};
  var CATEGORICAL_COLUMNS = ['source', 'courier', 'arrived'];
  var SOURCE_OPTIONS = ['1688', 'Taobao'];
  var sortKey = 'createdAt';
  var sortDir = 'desc';
  var visibleColumns = loadVisibleColumns();
  var rowDetailsHideTimer = null;
  var processingBatchCount = 0;
  var batchJobs = [];
  var expandedBatchIds = {};

  function updateProcessingIndicator() {
    var el = document.getElementById('uploadProcessingIndicator');
    var textEl = document.getElementById('uploadProcessingText');
    if (!el || !textEl) return;
    if (processingBatchCount <= 0) {
      el.classList.add('hidden');
      return;
    }
    el.classList.remove('hidden');
    textEl.textContent = processingBatchCount === 1 ? 'Processing 1 batch…' : 'Processing ' + processingBatchCount + ' batches…';
  }

  function getApiToken() {
    try {
      var s = localStorage.getItem(AUTH_API_KEY);
      if (!s) return null;
      var obj = JSON.parse(s);
      if (obj && obj.access_token && obj.user) return obj;
      return null;
    } catch (e) { return null; }
  }
  function getToken() {
    if (API_BASE_URL) {
      var api = getApiToken();
      if (api && api.user) {
        return {
          userId: api.user.id,
          username: api.user.username,
          role: api.user.role || 'user',
          roleId: api.user.roleId || '',
          permissions: api.user.permissions || []
        };
      }
      return null;
    }
    try {
      var s = localStorage.getItem(AUTH_KEY);
      if (!s) return null;
      var obj = JSON.parse(s);
      if (obj && obj.userId != null && obj.username) return obj;
      return null;
    } catch (e) { return null; }
  }
  function setToken(userOrApi) {
    try {
      if (API_BASE_URL && userOrApi && userOrApi.access_token && userOrApi.user) {
        localStorage.setItem(AUTH_API_KEY, JSON.stringify({ access_token: userOrApi.access_token, user: userOrApi.user }));
        return;
      }
      if (userOrApi && userOrApi.userId != null && userOrApi.username) {
        localStorage.setItem(AUTH_KEY, JSON.stringify({ userId: userOrApi.userId, username: userOrApi.username, role: userOrApi.role || 'user' }));
      }
    } catch (e) {}
  }
  function clearToken() {
    try {
      localStorage.removeItem(AUTH_KEY);
      localStorage.removeItem(AUTH_API_KEY);
    } catch (e) {}
  }
  function getAuthHeader() {
    if (!API_BASE_URL) return {};
    var api = getApiToken();
    if (!api || !api.access_token) return {};
    return { 'Authorization': 'Bearer ' + api.access_token };
  }
  function apiRequest(method, path, body, formData) {
    var url = API_BASE_URL.replace(/\/$/, '') + path;
    var opts = { method: method, headers: getAuthHeader() };
    if (formData) {
      opts.body = formData;
    } else if (body && method !== 'GET') {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(body);
    }
    return fetch(url, opts).then(function (res) {
      if (res.status === 401) { clearToken(); window.location.reload(); return Promise.reject(new Error('Unauthorized')); }
      if (!res.ok) return res.json().then(function (j) { return Promise.reject(new Error(j.detail || res.statusText)); }).catch(function () { return Promise.reject(new Error(res.statusText)); });
      if (res.status === 204) return Promise.resolve();
      return res.json();
    });
  }
  function apiLogin(username, password) { return apiRequest('POST', '/api/auth/login', { username: username, password: password }); }
  function apiGetMe() { return apiRequest('GET', '/api/auth/me'); }
  function apiListUsers() { return apiRequest('GET', '/api/users'); }
  function apiCreateUser(body) { return apiRequest('POST', '/api/users', body); }
  function apiUpdateUser(id, body) { return apiRequest('PATCH', '/api/users/' + encodeURIComponent(id), body); }
  function apiDeleteUser(id) { return apiRequest('DELETE', '/api/users/' + encodeURIComponent(id)); }
  function apiListRoles() { return apiRequest('GET', '/api/roles'); }
  function apiGetRole(id) { return apiRequest('GET', '/api/roles/' + encodeURIComponent(id)); }
  function apiCreateRole(body) { return apiRequest('POST', '/api/roles', body); }
  function apiUpdateRole(id, body) { return apiRequest('PATCH', '/api/roles/' + encodeURIComponent(id), body); }
  function apiDeleteRole(id) { return apiRequest('DELETE', '/api/roles/' + encodeURIComponent(id)); }
  function apiListPermissions() { return apiRequest('GET', '/api/permissions'); }
  function apiListRecords() { return apiRequest('GET', '/api/records'); }
  function apiGetRecord(id) { return apiRequest('GET', '/api/records/' + encodeURIComponent(id)); }
  function apiUpdateRecord(id, body) { return apiRequest('PATCH', '/api/records/' + encodeURIComponent(id), body); }
  function apiDeleteRecord(id) { return apiRequest('DELETE', '/api/records/' + encodeURIComponent(id)); }
  function apiProcessBatch(formData) { return apiRequest('POST', '/api/batches/process', null, formData); }
  function apiFilesProcessedUrl(relativePath) { return API_BASE_URL.replace(/\/$/, '') + '/api/files/processed/' + encodeURIComponent(relativePath); }
  function showLogin() {
    var lp = document.getElementById('loginPanel');
    var app = document.getElementById('appContainer');
    if (lp) lp.classList.remove('hidden');
    if (app) app.classList.add('hidden');
  }
  function showApp() {
    var lp = document.getElementById('loginPanel');
    var app = document.getElementById('appContainer');
    if (lp) lp.classList.add('hidden');
    if (app) app.classList.remove('hidden');
  }

  function loadUsers() {
    try {
      var s = localStorage.getItem(USERS_KEY);
      if (s) {
        var arr = JSON.parse(s);
        if (arr && Array.isArray(arr) && arr.length) return arr;
      }
    } catch (e) {}
    return [];
  }

  function bootstrapDefaultUser() {
    var users = loadUsers();
    if (users.length) return;
    var admin = { id: 'user-' + Date.now(), username: 'admin', password: 'admin', role: 'admin', createdAt: new Date().toISOString() };
    users.push(admin);
    try { localStorage.setItem(USERS_KEY, JSON.stringify(users)); } catch (e) {}
  }

  function saveUsers(users) {
    try { localStorage.setItem(USERS_KEY, JSON.stringify(users)); } catch (e) {}
  }

  function initLoginForm() {
    if (!API_BASE_URL) bootstrapDefaultUser();
    var form = document.getElementById('loginForm');
    if (form) {
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var userInput = (document.getElementById('loginUser') && document.getElementById('loginUser').value) ? document.getElementById('loginUser').value.trim() : '';
        var pass = document.getElementById('loginPass') ? document.getElementById('loginPass').value : '';
        if (!userInput || !pass) { alert('Enter username and password'); return; }
        if (API_BASE_URL) {
          apiLogin(userInput, pass).then(function (data) {
            setToken({ access_token: data.access_token, user: data.user });
            showApp();
            init();
          }).catch(function (err) { alert(err.message || 'Login failed'); });
          return;
        }
        var users = loadUsers();
        var match = null;
        for (var i = 0; i < users.length; i++) {
          if (users[i].username === userInput && users[i].password === pass) { match = users[i]; break; }
        }
        if (!match) { alert('Invalid username or password'); return; }
        setToken({ userId: match.id, username: match.username, role: match.role || 'user' });
        showApp();
        init();
      });
    }
  }

  function loadRecords() {
    if (API_BASE_URL) return [];
    try {
      var s = localStorage.getItem(STORAGE_KEY);
      if (s) {
        var r = JSON.parse(s);
        if (r && r.length) {
          r.forEach(function (rec) {
            if (rec.batchNumber == null) rec.batchNumber = 1;
            if (!rec.createdAt) rec.createdAt = '';
            if (!rec.lastModifiedAt) rec.lastModifiedAt = rec.createdAt || '';
          });
          return r;
        }
      }
    } catch (e) {}
    return defaultRecords.slice();
  }
  function fetchRecordsThen(cb) {
    if (!API_BASE_URL) { cb(sampleRecords); return; }
    apiListRecords().then(function (list) {
      sampleRecords = list || [];
      if (cb) cb(sampleRecords);
    }).catch(function () { if (cb) cb(sampleRecords); });
  }

  function getNextBatchNumber() {
    var max = 0;
    sampleRecords.forEach(function (r) {
      var n = Number(r.batchNumber);
      if (!isNaN(n) && n > max) max = n;
    });
    return max + 1;
  }

  function formatDate(iso) {
    if (!iso || typeof iso !== 'string') return '—';
    try {
      var d = new Date(iso);
      if (isNaN(d.getTime())) return '—';
      var y = d.getFullYear();
      var m = String(d.getMonth() + 1).padStart(2, '0');
      var day = String(d.getDate()).padStart(2, '0');
      var h = String(d.getHours()).padStart(2, '0');
      var min = String(d.getMinutes()).padStart(2, '0');
      return y + '-' + m + '-' + day + ' ' + h + ':' + min;
    } catch (e) { return '—'; }
  }

  function loadSchedule() {
    try {
      var s = localStorage.getItem(SCHEDULE_KEY);
      if (s) { var list = JSON.parse(s); if (list && Array.isArray(list)) return list; }
    } catch (e) {}
    return [];
  }

  function loadVisibleColumns() {
    try {
      var s = localStorage.getItem(COLUMNS_KEY);
      if (s) {
        var arr = JSON.parse(s);
        if (arr && Array.isArray(arr) && arr.length) {
          if (arr.indexOf('select') === -1) arr.unshift('select');
          return arr;
        }
      }
    } catch (e) {}
    return DEFAULT_VISIBLE.slice();
  }

  function saveVisibleColumns() {
    try {
      localStorage.setItem(COLUMNS_KEY, JSON.stringify(visibleColumns));
    } catch (e) {}
  }

  function saveSchedule() {
    try {
      localStorage.setItem(SCHEDULE_KEY, JSON.stringify(scheduledItems));
    } catch (e) {}
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(sampleRecords));
    } catch (e) {}
  }

  function deleteRecordAtIndex(idx) {
    var rec = sampleRecords[idx];
    if (!rec) return;
    if (API_BASE_URL && rec.id) {
      apiDeleteRecord(rec.id).then(function () {
        sampleRecords.splice(idx, 1);
        refreshAll();
      }).catch(function (err) { alert(err.message || 'Delete failed'); });
      return;
    }
    sampleRecords.splice(idx, 1);
    save();
  }

  function getRecordSearchString(r) {
    var bn = r.batchNumber != null ? String(r.batchNumber) : '';
    var ca = formatDate(r.createdAt || '');
    var lm = formatDate(r.lastModifiedAt || '');
    return [bn, ca, lm, r.source || '', r.file || '', r.courier || '', r.tracking || '', r.arrived || '', (r.arrivalDate != null ? r.arrivalDate : '') || '', r.receiver || '', r.notes || ''].join(' ').toLowerCase();
  }

  function getColumnDisplayValue(r, colId) {
    if (colId === 'createdAt' || colId === 'lastModifiedAt') return formatDate(r[colId] || '');
    var v = r[colId];
    return v != null ? String(v) : '';
  }

  function recordMatchesColumnFilter(r, colId, value) {
    var display = getColumnDisplayValue(r, colId).toLowerCase();
    if (CATEGORICAL_COLUMNS.indexOf(colId) !== -1) {
      var selected = value;
      if (!selected || !selected.length) return true;
      var raw = (r[colId] != null ? String(r[colId]).trim() : '') || '—';
      return selected.indexOf(raw) !== -1;
    }
    var q = (value && String(value).trim()) ? String(value).trim().toLowerCase() : '';
    if (!q) return true;
    return display.indexOf(q) !== -1;
  }

  function getFilteredRecords() {
    var list = sampleRecords.slice();
    var indices = list.map(function (_, i) { return i; });
    var q = (filterText && filterText.trim()) ? filterText.trim().toLowerCase() : '';
    if (q) {
      var nextList = [];
      var nextIndices = [];
      list.forEach(function (r, i) {
        if (getRecordSearchString(r).indexOf(q) !== -1) { nextList.push(r); nextIndices.push(indices[i]); }
      });
      list = nextList;
      indices = nextIndices;
    }
    Object.keys(columnFilters).forEach(function (colId) {
      var value = columnFilters[colId];
      var isEmpty = CATEGORICAL_COLUMNS.indexOf(colId) !== -1
        ? (!value || !value.length)
        : (!value || !String(value).trim());
      if (isEmpty) return;
      var nextList = [];
      var nextIndices = [];
      list.forEach(function (r, i) {
        if (recordMatchesColumnFilter(r, colId, value)) { nextList.push(r); nextIndices.push(indices[i]); }
      });
      list = nextList;
      indices = nextIndices;
    });
    return { list: list, indices: indices };
  }

  function getSortValue(r, idx, key) {
    if (key === 'rowNum') return idx;
    var v = r[key];
    if (key === 'createdAt' || key === 'lastModifiedAt') return v ? new Date(v).getTime() : 0;
    return v != null ? String(v).toLowerCase() : '';
  }

  function getFilteredAndSortedRecords() {
    var out = getFilteredRecords();
    var list = out.list;
    var indices = out.indices;
    if (sortKey && list.length > 1) {
      var pairs = list.map(function (r, i) { return { r: r, i: indices[i] }; });
      var mult = sortDir === 'asc' ? 1 : -1;
      pairs.sort(function (a, b) {
        var va = getSortValue(a.r, a.i, sortKey);
        var vb = getSortValue(b.r, b.i, sortKey);
        if (typeof va === 'number' && typeof vb === 'number') return mult * (va - vb);
        return mult * (String(va).localeCompare(String(vb)));
      });
      list = pairs.map(function (p) { return p.r; });
      indices = pairs.map(function (p) { return p.i; });
    }
    return { list: list, indices: indices };
  }

  function hasActiveFilters() {
    if (filterText && filterText.trim()) return true;
    return Object.keys(columnFilters).some(function (colId) {
      var v = columnFilters[colId];
      return CATEGORICAL_COLUMNS.indexOf(colId) !== -1 ? (v && v.length) : (v && String(v).trim());
    });
  }

  function applyFilter() {
    var out = getFilteredAndSortedRecords();
    renderTable('recordsTableBody', out.list, out.indices);
    applyColumnVisibility();
    updateColumnFilterBadges();
    var countEl = document.getElementById('filterCount');
    if (countEl) {
      if (hasActiveFilters()) countEl.textContent = out.list.length + ' of ' + sampleRecords.length;
      else countEl.textContent = '';
    }
    document.querySelectorAll('#recordsTable thead th.th-sortable').forEach(function (th) {
      var key = th.getAttribute('data-sort');
      th.setAttribute('aria-sort', key === sortKey ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none');
      th.classList.remove('sort-asc', 'sort-desc');
      if (key === sortKey) th.classList.add(sortDir === 'asc' ? 'sort-asc' : 'sort-desc');
    });
  }

  function applyColumnVisibility() {
    document.querySelectorAll('#recordsTable thead th[data-column-id]').forEach(function (th) {
      var id = th.getAttribute('data-column-id');
      th.classList.toggle('col-hidden', visibleColumns.indexOf(id) === -1);
    });
    document.querySelectorAll('#recordsTable tbody tr td[data-column-id]').forEach(function (td) {
      var id = td.getAttribute('data-column-id');
      td.classList.toggle('col-hidden', visibleColumns.indexOf(id) === -1);
    });
  }

  function buildRowDetailsContent(r) {
    var labels = { batchNumber: 'Batch #', createdAt: 'Create date', lastModifiedAt: 'Last modified', source: 'Source', file: 'Image File', courier: 'Courier', tracking: 'Tracking Number', arrived: 'Status', arrivalDate: 'Arrival date', receiver: 'Receiver address', notes: 'System note' };
    var html = '<div class="row-details-title">Record details</div>';
    ['batchNumber', 'createdAt', 'lastModifiedAt', 'source', 'file', 'courier', 'tracking', 'arrived', 'arrivalDate', 'receiver', 'notes'].forEach(function (key) {
      var val = key === 'createdAt' || key === 'lastModifiedAt' ? formatDate(r[key]) : (r[key] != null ? String(r[key]) : '—');
      if (val.length > 80) val = val.slice(0, 77) + '…';
      html += '<div class="row-details-row"><span class="row-details-label">' + escapeHtml(labels[key] || key) + '</span> ' + escapeHtml(val) + '</div>';
    });
    return html;
  }

  function showRowDetails(tr, idx) {
    var r = sampleRecords[idx];
    if (!r) return;
    var pop = document.getElementById('rowDetailsPopover');
    if (!pop) return;
    pop.innerHTML = buildRowDetailsContent(r);
    pop.classList.remove('hidden');
    var rect = tr.getBoundingClientRect();
    pop.style.left = rect.left + 'px';
    pop.style.top = (rect.bottom + 4) + 'px';
    pop.style.maxWidth = Math.max(rect.width, 320) + 'px';
    if (rowDetailsHideTimer) clearTimeout(rowDetailsHideTimer);
    rowDetailsHideTimer = null;
  }

  function hideRowDetails() {
    if (rowDetailsHideTimer) clearTimeout(rowDetailsHideTimer);
    rowDetailsHideTimer = setTimeout(function () {
      var pop = document.getElementById('rowDetailsPopover');
      if (pop) pop.classList.add('hidden');
      rowDetailsHideTimer = null;
    }, 150);
  }

  function cancelHideRowDetails() {
    if (rowDetailsHideTimer) { clearTimeout(rowDetailsHideTimer); rowDetailsHideTimer = null; }
  }

  function openRowActionDropdown(btn, idx) {
    var dropdown = document.getElementById('rowActionDropdown');
    if (!dropdown) return;
    var open = !dropdown.classList.contains('hidden') && dropdown.getAttribute('data-row-index') === String(idx);
    if (open) { dropdown.classList.add('hidden'); dropdown.removeAttribute('data-row-index'); return; }
    dropdown.setAttribute('data-row-index', idx);
    dropdown.innerHTML =
      '<button type="button" class="row-action-item" data-action="preview">Preview</button>' +
      '<button type="button" class="row-action-item" data-action="reprocess">Reprocess</button>' +
      '<button type="button" class="row-action-item row-action-delete" data-action="delete">Delete</button>';
    dropdown.querySelectorAll('.row-action-item').forEach(function (item) {
      item.addEventListener('click', function () {
        var action = item.getAttribute('data-action');
        if (action === 'preview' || action === 'reprocess') openPreviewModal(idx);
        else if (action === 'delete' && confirm('Delete this record?')) { deleteRecordAtIndex(idx); refreshAll(); }
        dropdown.classList.add('hidden');
        dropdown.removeAttribute('data-row-index');
      });
    });
    var rect = btn.getBoundingClientRect();
    dropdown.style.left = rect.left + 'px';
    dropdown.style.top = (rect.bottom + 4) + 'px';
    dropdown.style.minWidth = Math.max(rect.width, 100) + 'px';
    dropdown.classList.remove('hidden');
  }

  function closeRowActionDropdown() {
    var dropdown = document.getElementById('rowActionDropdown');
    if (dropdown) { dropdown.classList.add('hidden'); dropdown.removeAttribute('data-row-index'); }
  }

  function initRowActionDropdown() {
    var dropdown = document.getElementById('rowActionDropdown');
    if (!dropdown) return;
    dropdown.addEventListener('click', function (e) { e.stopPropagation(); });
    document.addEventListener('click', closeRowActionDropdown);
  }

  function updateRecordsSelectionUI() {
    var selectAllCb = document.getElementById('recordsSelectAll');
    var deleteBtn = document.getElementById('deleteSelectedRecordsBtn');
    if (!selectAllCb || !deleteBtn) return;
    var checkboxes = document.querySelectorAll('#recordsTableBody .record-select-cb:not(:disabled)');
    var checked = document.querySelectorAll('#recordsTableBody .record-select-cb:not(:disabled):checked');
    var count = checked.length;
    selectAllCb.checked = checkboxes.length > 0 && count === checkboxes.length;
    selectAllCb.indeterminate = count > 0 && count < checkboxes.length;
    deleteBtn.disabled = count === 0;
    deleteBtn.textContent = count === 0 ? 'Delete selected' : 'Delete selected (' + count + ')';
  }

  function renderTable(tbodyId, records, globalIndices) {
    var tbody = document.getElementById(tbodyId);
    if (!tbody) return;
    if (!globalIndices) globalIndices = records.map(function (_, i) { return i; });
    tbody.innerHTML = '';
    records.forEach(function (r, i) {
      var idx = globalIndices[i];
      var tr = document.createElement('tr');
      var arrived = r.bold ? '<strong>' + escapeHtml(r.arrived) + '</strong>' : escapeHtml(r.arrived);
      var source = (r.source && r.source.trim()) ? escapeHtml(r.source) : '—';
      var batchNum = r.batchNumber != null ? escapeHtml(String(r.batchNumber)) : '—';
      var created = formatDate(r.createdAt);
      var modified = formatDate(r.lastModifiedAt);
      var fileDisplay = r.file ? (r.file.indexOf('/') !== -1 ? r.file.split('/').pop() : r.file) : '';
      var recordId = r.id ? String(r.id) : '';
      var canSelect = !!recordId;
      var checked = canSelect && selectedRecordIds[recordId] ? ' checked' : '';
      var disabled = canSelect ? '' : ' disabled';
      tr.setAttribute('data-index', idx);
      tr.innerHTML =
        '<td data-column-id="select" class="td-select"><input type="checkbox" class="record-select-cb" data-record-id="' + escapeHtml(recordId) + '"' + checked + disabled + ' aria-label="Select row"></td>' +
        '<td data-column-id="rowNum"><span class="td-clamp">' + (idx + 1) + '</span></td>' +
        '<td data-column-id="batchNumber"><span class="td-clamp">' + batchNum + '</span></td>' +
        '<td data-column-id="createdAt"><span class="td-clamp">' + created + '</span></td>' +
        '<td data-column-id="lastModifiedAt"><span class="td-clamp">' + modified + '</span></td>' +
        '<td data-column-id="source"><span class="td-clamp">' + source + '</span></td>' +
        '<td data-column-id="file" class="cell-image-file" role="button" tabindex="0" title="Click to view image and result"><span class="td-clamp">' + escapeHtml(fileDisplay) + '</span></td>' +
        '<td data-column-id="courier"><span class="td-clamp">' + escapeHtml(r.courier) + '</span></td>' +
        '<td data-column-id="tracking"><span class="td-clamp">' + escapeHtml(r.tracking) + '</span></td>' +
        '<td data-column-id="arrived"><span class="td-clamp">' + arrived + '</span></td>' +
        '<td data-column-id="arrivalDate"><span class="td-clamp">' + escapeHtml(r.arrivalDate != null ? r.arrivalDate : '—') + '</span></td>' +
        '<td data-column-id="receiver"><span class="td-clamp">' + escapeHtml(r.receiver) + '</span></td>' +
        '<td data-column-id="notes"><span class="td-clamp">' + escapeHtml(r.notes) + '</span></td>' +
        '<td data-column-id="actions" class="row-actions"><button type="button" class="btn-row-more" data-index="' + idx + '" aria-haspopup="true" aria-expanded="false">Actions ▾</button></td>';
      tr.addEventListener('mouseenter', function () { showRowDetails(tr, idx); });
      tr.addEventListener('mouseleave', function () { hideRowDetails(); });
      tr.querySelector('.cell-image-file').addEventListener('click', function () { openPreviewModal(idx); });
      tr.querySelector('.cell-image-file').addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openPreviewModal(idx); } });
      tr.querySelector('.btn-row-more').addEventListener('click', function (e) { e.stopPropagation(); openRowActionDropdown(e.target, idx); });
      var selectCb = tr.querySelector('.record-select-cb');
      if (selectCb && recordId) {
        selectCb.addEventListener('change', function () {
          if (selectCb.checked) selectedRecordIds[recordId] = true;
          else delete selectedRecordIds[recordId];
          updateRecordsSelectionUI();
        });
      }
      tbody.appendChild(tr);
    });
    updateRecordsSelectionUI();
  }

  function getPreviewImageSrc(record) {
    if (record.imageUrl) return record.imageUrl;
    if (record.imageData) return record.imageData;
    if (API_BASE_URL && record.file) return apiFilesProcessedUrl(record.file);
    return '../processed/' + encodeURIComponent(record.file || '');
  }
  function loadPreviewImageWithAuth(img, record, onError) {
    if (!API_BASE_URL || !record.file) { onError(); return; }
    var url = apiFilesProcessedUrl(record.file);
    fetch(url, { headers: getAuthHeader() }).then(function (res) {
      if (!res.ok) { onError(); return; }
      return res.blob();
    }).then(function (blob) {
      if (blob) img.src = URL.createObjectURL(blob);
      else onError();
    }).catch(onError);
  }

  function recordForRawDisplay(r) {
    var copy = {};
    for (var k in r) {
      if (k === 'imageData') copy[k] = r[k] ? '(data URL, ' + (String(r[k]).length) + ' chars)' : '';
      else copy[k] = r[k];
    }
    return copy;
  }

  var previewRecordIndex = null;

  function setPreviewEditMode(editing) {
    var inputs = document.querySelectorAll('#previewModal .preview-input');
    for (var i = 0; i < inputs.length; i++) inputs[i].disabled = !editing;
    document.getElementById('previewEdit').classList.toggle('hidden', editing);
    document.getElementById('previewSave').classList.toggle('hidden', !editing);
  }

  function openPreviewModal(idx) {
    var r = sampleRecords[idx];
    if (!r) return;
    previewRecordIndex = idx;
    setPreviewEditMode(false);
    document.getElementById('previewInputSource').value = r.source || '';
    document.getElementById('previewInputFile').value = r.file || '';
    document.getElementById('previewInputCourier').value = r.courier || '';
    document.getElementById('previewInputTracking').value = r.tracking || '';
    document.getElementById('previewInputArrived').value = r.arrived || '';
    document.getElementById('previewInputArrivalDate').value = (r.arrivalDate != null ? r.arrivalDate : '') || '';
    document.getElementById('previewInputReceiver').value = r.receiver || '';
    document.getElementById('previewInputNotes').value = r.notes || '';
    updatePreviewRawDisplay(r);
    var img = document.getElementById('previewImage');
    var placeholder = document.getElementById('previewImagePlaceholder');
    img.classList.add('hidden');
    placeholder.classList.add('hidden');
    img.onerror = function () { img.classList.add('hidden'); placeholder.classList.remove('hidden'); };
    img.onload = function () { img.classList.remove('hidden'); placeholder.classList.add('hidden'); };
    if (API_BASE_URL && r.id && r.file) {
      loadPreviewImageWithAuth(img, r, function () { img.classList.add('hidden'); placeholder.classList.remove('hidden'); });
    } else {
      img.src = getPreviewImageSrc(r);
    }
    if (!r.imageUrl && !r.imageData) img.alt = 'Tracking: ' + (r.file || '');
    document.getElementById('previewModal').classList.remove('hidden');
  }

  function updatePreviewRawDisplay(r) {
    var rawEl = document.getElementById('previewRaw');
    if (rawEl && r) rawEl.textContent = JSON.stringify(recordForRawDisplay(r), null, 2);
  }

  function savePreviewEdit() {
    if (previewRecordIndex == null) return;
    var r = sampleRecords[previewRecordIndex];
    var body = {
      source: document.getElementById('previewInputSource').value.trim(),
      file: document.getElementById('previewInputFile').value.trim(),
      courier: document.getElementById('previewInputCourier').value.trim(),
      tracking: document.getElementById('previewInputTracking').value.trim(),
      arrived: document.getElementById('previewInputArrived').value.trim(),
      arrivalDate: document.getElementById('previewInputArrivalDate').value.trim(),
      receiver: document.getElementById('previewInputReceiver').value.trim(),
      notes: document.getElementById('previewInputNotes').value.trim()
    };
    if (API_BASE_URL && r.id) {
      apiUpdateRecord(r.id, body).then(function (updated) {
        r.source = updated.source; r.file = updated.file; r.courier = updated.courier;
        r.tracking = updated.tracking; r.arrived = updated.arrived; r.arrivalDate = updated.arrivalDate; r.receiver = updated.receiver; r.notes = updated.notes;
        r.lastModifiedAt = updated.lastModifiedAt;
        updatePreviewRawDisplay(r);
        setPreviewEditMode(false);
        refreshAll();
      }).catch(function (err) { alert(err.message || 'Save failed'); });
      return;
    }
    r.source = body.source; r.file = body.file; r.courier = body.courier; r.tracking = body.tracking;
    r.arrived = body.arrived; r.arrivalDate = body.arrivalDate; r.receiver = body.receiver; r.notes = body.notes;
    r.lastModifiedAt = new Date().toISOString();
    save();
    updatePreviewRawDisplay(r);
    setPreviewEditMode(false);
    refreshAll();
  }

  function closePreviewModal() {
    setPreviewEditMode(false);
    previewRecordIndex = null;
    document.getElementById('previewModal').classList.add('hidden');
    document.getElementById('previewImage').src = '';
  }

  function openLightbox(url) {
    if (!url) return;
    document.getElementById('lightboxImage').src = url;
    document.getElementById('imageLightboxModal').classList.remove('hidden');
  }

  function closeLightbox() {
    document.getElementById('imageLightboxModal').classList.add('hidden');
    document.getElementById('lightboxImage').src = '';
  }

  function refreshAll() {
    applyFilter();
  }

  function escapeHtml(s) {
    if (s == null) return '';
    var div = document.createElement('div');
    div.textContent = s;
    return div.innerHTML;
  }

  function showPanel(panelId) {
    document.querySelectorAll('.panel').forEach(function (p) { p.classList.remove('active'); });
    document.querySelectorAll('nav button[data-tab]').forEach(function (b) { b.classList.remove('active'); });
    var panel = document.getElementById(panelId);
    if (panel) panel.classList.add('active');
    var btn = document.querySelector('nav button[data-tab="' + panelId + '"]');
    if (btn) btn.classList.add('active');
    if (panelId === 'records') applyFilter();
    if (panelId === 'users') renderUsersTable();
    if (panelId === 'roles') renderRolesTable();
  }

  function initTabs() {
    document.querySelectorAll('nav button[data-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        showPanel(btn.getAttribute('data-tab'));
      });
    });
  }

  function downloadBlob(blob, filename) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  function exportCsv(records) {
    var headers = ['#', 'Batch #', 'Create date', 'Last modified', 'Source', 'Image File', 'Courier', 'Tracking Number', 'Last Arrived / Status', 'Arrival date', 'Receiver address', 'System note'];
    var rows = records.map(function (r, i) {
      return [i + 1, r.batchNumber != null ? r.batchNumber : '', formatDate(r.createdAt), formatDate(r.lastModifiedAt), r.source || '', r.file, r.courier, r.tracking, r.arrived, (r.arrivalDate != null ? r.arrivalDate : '') || '', r.receiver, r.notes].map(function (c) { return '"' + String(c).replace(/"/g, '""') + '"'; }).join(',');
    });
    var csv = [headers.join(','), rows.join('\n')].join('\n');
    downloadBlob(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }), 'tracking-export.csv');
  }

  function exportJson(records) {
    var data = records.map(function (r, i) {
      return { '#': i + 1, batch_number: r.batchNumber != null ? r.batchNumber : null, created_at: r.createdAt || '', last_modified: r.lastModifiedAt || '', source: r.source || '', image_file: r.file, courier: r.courier, tracking_number: r.tracking, last_arrived_status: r.arrived, arrival_date: (r.arrivalDate != null ? r.arrivalDate : '') || '', receiver_address: r.receiver, system_note: r.notes };
    });
    downloadBlob(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), 'tracking-export.json');
  }

  function initExport() {
    document.getElementById('exportAllCsv').addEventListener('click', function () {
      var out = getFilteredAndSortedRecords();
      exportCsv(out.list);
    });
    document.getElementById('exportAllJson').addEventListener('click', function () {
      var out = getFilteredAndSortedRecords();
      exportJson(out.list);
    });
  }

  function initRecordsSelection() {
    var selectAllCb = document.getElementById('recordsSelectAll');
    var deleteBtn = document.getElementById('deleteSelectedRecordsBtn');
    if (!selectAllCb || !deleteBtn) return;
    selectAllCb.addEventListener('change', function () {
      var checkboxes = document.querySelectorAll('#recordsTableBody .record-select-cb:not(:disabled)');
      if (selectAllCb.checked) {
        checkboxes.forEach(function (cb) {
          var id = cb.getAttribute('data-record-id');
          if (id) selectedRecordIds[id] = true;
          cb.checked = true;
        });
      } else {
        checkboxes.forEach(function (cb) {
          var id = cb.getAttribute('data-record-id');
          if (id) delete selectedRecordIds[id];
          cb.checked = false;
        });
      }
      updateRecordsSelectionUI();
    });
    deleteBtn.addEventListener('click', function () {
      var ids = Object.keys(selectedRecordIds);
      if (ids.length === 0) return;
      if (!confirm('Delete ' + ids.length + ' selected record(s)?')) return;
      var promises = ids.map(function (id) { return apiDeleteRecord(id); });
      Promise.all(promises).then(function () {
        selectedRecordIds = {};
        if (API_BASE_URL) fetchRecordsThen(applyFilter);
        else {
          sampleRecords = sampleRecords.filter(function (r) { return ids.indexOf(r.id) === -1; });
          save();
          applyFilter();
        }
      }).catch(function (err) {
        alert(err.message || 'Delete failed');
        selectedRecordIds = {};
        if (API_BASE_URL) fetchRecordsThen(applyFilter);
        else applyFilter();
      });
    });
  }

  function initFilter() {
    var input = document.getElementById('recordFilter');
    if (!input) return;
    input.addEventListener('input', function () {
      filterText = input.value;
      applyFilter();
    });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { input.value = ''; filterText = ''; applyFilter(); input.blur(); }
    });
  }

  function getUniqueColumnValues(colId) {
    var set = {};
    sampleRecords.forEach(function (r) {
      var raw = (r[colId] != null ? String(r[colId]).trim() : '') || '—';
      set[raw] = true;
    });
    return Object.keys(set).sort();
  }

  function updateColumnFilterBadges() {
    document.querySelectorAll('.th-filter-btn').forEach(function (btn) {
      var colId = btn.getAttribute('data-column-id');
      var v = columnFilters[colId];
      var active = CATEGORICAL_COLUMNS.indexOf(colId) !== -1 ? (v && v.length) : (v && String(v).trim());
      btn.classList.toggle('th-filter-active', !!active);
    });
  }

  function openColumnFilterDropdown(btn, colId) {
    var dropdown = document.getElementById('columnFilterDropdown');
    if (!dropdown) return;
    var isCategorical = CATEGORICAL_COLUMNS.indexOf(colId) !== -1;
    var current = columnFilters[colId];
    dropdown.innerHTML = '';
    if (isCategorical) {
      var options = colId === 'source' ? SOURCE_OPTIONS : getUniqueColumnValues(colId);
      options.forEach(function (opt) {
        var label = document.createElement('label');
        label.className = 'column-filter-check';
        var cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.value = opt;
        cb.checked = current && current.indexOf(opt) !== -1;
        cb.addEventListener('change', function () {
          var arr = columnFilters[colId] ? columnFilters[colId].slice() : [];
          if (cb.checked) arr.push(opt);
          else arr = arr.filter(function (x) { return x !== opt; });
          if (arr.length) columnFilters[colId] = arr; else delete columnFilters[colId];
          applyFilter();
        });
        label.appendChild(cb);
        label.appendChild(document.createTextNode(opt));
        dropdown.appendChild(label);
      });
    } else {
      var wrap = document.createElement('div');
      wrap.className = 'column-filter-contains';
      var input = document.createElement('input');
      input.type = 'text';
      input.placeholder = 'Contains…';
      input.value = current && typeof current === 'string' ? current : '';
      input.addEventListener('input', function () {
        var val = input.value.trim();
        if (val) columnFilters[colId] = val;
        else { delete columnFilters[colId]; }
        applyFilter();
      });
      wrap.appendChild(input);
      dropdown.appendChild(wrap);
    }
    var clearLink = document.createElement('button');
    clearLink.type = 'button';
    clearLink.className = 'column-filter-clear';
    clearLink.textContent = 'Clear';
    clearLink.addEventListener('click', function () {
      delete columnFilters[colId];
      dropdown.classList.add('hidden');
      applyFilter();
    });
    dropdown.appendChild(clearLink);
    var rect = btn.getBoundingClientRect();
    dropdown.style.left = rect.left + 'px';
    dropdown.style.top = (rect.bottom + 4) + 'px';
    dropdown.style.minWidth = Math.max(rect.width, 160) + 'px';
    dropdown.classList.remove('hidden');
    if (!isCategorical) dropdown.querySelector('input').focus();
  }

  function initColumnFilters() {
    var dropdown = document.getElementById('columnFilterDropdown');
    if (!dropdown) return;
    document.querySelectorAll('.th-filter-btn').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        var colId = btn.getAttribute('data-column-id');
        var open = !dropdown.classList.contains('hidden') && dropdown.getAttribute('data-current-column') === colId;
        if (open) { dropdown.classList.add('hidden'); dropdown.removeAttribute('data-current-column'); return; }
        dropdown.setAttribute('data-current-column', colId);
        openColumnFilterDropdown(btn, colId);
      });
    });
    document.addEventListener('click', function () {
      dropdown.classList.add('hidden');
      dropdown.removeAttribute('data-current-column');
    });
    dropdown.addEventListener('click', function (e) { e.stopPropagation(); });
  }

  function initSort() {
    document.querySelectorAll('#recordsTable thead th.th-sortable').forEach(function (th) {
      th.addEventListener('click', function (e) {
        if (e.target.closest('.th-filter-btn')) return;
        var key = th.getAttribute('data-sort');
        if (sortKey === key) sortDir = sortDir === 'asc' ? 'desc' : 'asc';
        else { sortKey = key; sortDir = (key === 'createdAt' || key === 'lastModifiedAt' || key === 'batchNumber') ? 'desc' : 'asc'; }
        applyFilter();
      });
    });
  }

  function initCustomizeColumns() {
    var btn = document.getElementById('customizeColumnsBtn');
    var dropdown = document.getElementById('customizeDropdown');
    if (!btn || !dropdown) return;
    COLUMN_IDS.forEach(function (id) {
      if (id === 'actions') return;
      var cb = dropdown.querySelector('input[data-col="' + id + '"]');
      if (cb) cb.checked = visibleColumns.indexOf(id) !== -1;
    });
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      var open = !dropdown.classList.contains('hidden');
      dropdown.classList.toggle('hidden', open);
      btn.setAttribute('aria-expanded', !open);
    });
    dropdown.querySelectorAll('input[data-col]').forEach(function (cb) {
      cb.addEventListener('change', function () {
        var id = cb.getAttribute('data-col');
        if (cb.checked) { if (visibleColumns.indexOf(id) === -1) visibleColumns.push(id); }
        else visibleColumns = visibleColumns.filter(function (c) { return c !== id; });
        if (visibleColumns.indexOf('actions') === -1) visibleColumns.push('actions');
        saveVisibleColumns();
        applyFilter();
        dropdown.classList.add('hidden');
        btn.setAttribute('aria-expanded', 'false');
      });
    });
    document.addEventListener('click', function () {
      dropdown.classList.add('hidden');
      btn.setAttribute('aria-expanded', 'false');
    });
    dropdown.addEventListener('click', function (e) { e.stopPropagation(); });
  }

  function initRowDetailsPopover() {
    var pop = document.getElementById('rowDetailsPopover');
    if (pop) {
      pop.addEventListener('mouseenter', cancelHideRowDetails);
      pop.addEventListener('mouseleave', hideRowDetails);
    }
  }

  function addBatchFromFiles(files, imageDataMap, sourcePerFile) {
    if (!files || !files.length) return;
    var batchNum = getNextBatchNumber();
    var now = new Date().toISOString();
    for (var i = 0; i < files.length; i++) {
      var name = files[i].name || 'image-' + (i + 1) + '.jpg';
      var rec = { batchNumber: batchNum, createdAt: now, lastModifiedAt: now, file: name, courier: '—', tracking: '—', arrived: '—', arrivalDate: '—', receiver: '—', notes: 'Mock: processed from upload' };
      if (imageDataMap && imageDataMap[name]) rec.imageData = imageDataMap[name];
      if (sourcePerFile && sourcePerFile[i] && String(sourcePerFile[i]).trim()) rec.source = String(sourcePerFile[i]).trim();
      sampleRecords.push(rec);
    }
    save();
    refreshAll();
    renderScheduleList();
  }

  function removePendingFile(idx) {
    if (!pendingFiles || !Array.isArray(pendingFiles)) return;
    pendingFiles.splice(idx, 1);
    updateUploadUI();
  }

  function getPreviewSourcePerFile() {
    var tbody = document.getElementById('uploadPreviewBody');
    if (!tbody) return [];
    var rows = tbody.querySelectorAll('tr');
    var out = [];
    for (var i = 0; i < rows.length; i++) {
      var select = rows[i].querySelector('select.source-select');
      out.push(select ? select.value : '');
    }
    return out;
  }

  function processNow() {
    if (!pendingFiles || !pendingFiles.length) return;
    if (API_BASE_URL) {
      var formData = new FormData();
      var files = Array.isArray(pendingFiles) ? pendingFiles.slice() : Array.from(pendingFiles);
      var sourcePerFile = getPreviewSourcePerFile();
      var batchSource = '';
      for (var i = 0; i < files.length; i++) {
        formData.append('files', files[i]);
        if (!batchSource && sourcePerFile[i] && String(sourcePerFile[i]).trim()) batchSource = String(sourcePerFile[i]).trim();
      }
      if (batchSource) formData.append('source', batchSource);
      var clientId = 'batch-' + Date.now();
      var imageCount = files.length;
      batchJobs.push({ id: clientId, imageCount: imageCount, status: 'processing', records: null, errorMessage: null, batchId: null });
      pendingFiles = null;
      var fileInput = document.getElementById('fileInput');
      if (fileInput) fileInput.value = '';
      updateUploadUI();
      processingBatchCount++;
      renderBatchProgress();
      var formDataToSend = formData;
      requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          apiProcessBatch(formDataToSend).then(function (data) {
            var job = batchJobs.filter(function (j) { return j.id === clientId; })[0];
            if (job) {
              job.status = 'complete';
              job.records = data.records || [];
              job.batchId = data.batch_id || null;
            }
            var list = data.records || [];
            for (var j = 0; j < list.length; j++) sampleRecords.unshift(list[j]);
            refreshAll();
            renderBatchProgress();
          }).catch(function (err) {
            var job = batchJobs.filter(function (j) { return j.id === clientId; })[0];
            if (job) {
              job.status = 'error';
              job.errorMessage = err.message || 'Processing failed';
            }
            alert(err.message || 'Processing failed');
            renderBatchProgress();
          }).finally(function () {
            processingBatchCount--;
            updateProcessingIndicator();
          });
        });
      });
      return;
    }
    var map = {};
    var files = Array.isArray(pendingFiles) ? pendingFiles.slice() : Array.from(pendingFiles);
    var sourcePerFile = getPreviewSourcePerFile();
    var done = 0;
    function next() {
      if (done >= files.length) { addBatchFromFiles(files, map, sourcePerFile); pendingFiles = null; updateUploadUI(); return; }
      var f = files[done];
      var r = new FileReader();
      r.onload = function () { map[f.name] = r.result; done++; next(); };
      r.onerror = function () { done++; next(); };
      r.readAsDataURL(f);
    }
    next();
  }

  function buildPendingFileList() {
    if (!pendingFiles || !pendingFiles.length) return null;
    var sourcePerFile = getPreviewSourcePerFile();
    var fileList = [];
    var files = Array.isArray(pendingFiles) ? pendingFiles : Array.from(pendingFiles);
    for (var i = 0; i < files.length; i++) {
      var f = files[i];
      fileList.push({ name: f.name || 'image.jpg', source: (sourcePerFile[i] && String(sourcePerFile[i]).trim()) ? String(sourcePerFile[i]).trim() : '' });
    }
    return fileList;
  }

  function getScheduledForFromPreset(preset, customValue) {
    if (preset === 'custom' && customValue) {
      try {
        var d = new Date(customValue);
        if (!isNaN(d.getTime())) return d.toISOString();
      } catch (e) {}
      return null;
    }
    var now = Date.now();
    if (preset === 'asap') return null;
    if (preset === '30m') return new Date(now + 30 * 60 * 1000).toISOString();
    if (preset === '1h') return new Date(now + 60 * 60 * 1000).toISOString();
    if (preset === '4h') return new Date(now + 4 * 60 * 60 * 1000).toISOString();
    if (preset === 'tomorrow9') {
      var d = new Date();
      d.setDate(d.getDate() + 1);
      d.setHours(9, 0, 0, 0);
      return d.toISOString();
    }
    return null;
  }

  function formatScheduledFor(iso) {
    if (!iso) return 'As soon as possible';
    try {
      var d = new Date(iso);
      if (isNaN(d.getTime())) return 'As soon as possible';
      var now = new Date();
      var tomorrow = new Date(now);
      tomorrow.setDate(tomorrow.getDate() + 1);
      var isToday = d.getDate() === now.getDate() && d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
      var isTomorrow = d.getDate() === tomorrow.getDate() && d.getMonth() === tomorrow.getMonth() && d.getFullYear() === tomorrow.getFullYear();
      var h = d.getHours();
      var m = d.getMinutes();
      var timeStr = (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
      if (isToday) return 'Today ' + timeStr;
      if (isTomorrow) return 'Tomorrow ' + timeStr;
      var mon = d.getMonth() + 1;
      var day = d.getDate();
      var year = d.getFullYear();
      return year + '-' + (mon < 10 ? '0' : '') + mon + '-' + (day < 10 ? '0' : '') + day + ' ' + timeStr;
    } catch (e) { return 'As soon as possible'; }
  }

  function openScheduleTimeModal() {
    if (!pendingFiles || !pendingFiles.length) return;
    pendingScheduleFileList = buildPendingFileList();
    if (!pendingScheduleFileList || !pendingScheduleFileList.length) return;
    var preset = document.getElementById('scheduleTimePreset');
    var customWrap = document.getElementById('scheduleTimeCustomWrap');
    var customInput = document.getElementById('scheduleTimeCustom');
    if (preset) preset.value = 'asap';
    if (customWrap) customWrap.classList.add('hidden');
    var tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    tomorrow.setHours(9, 0, 0, 0);
    var y = tomorrow.getFullYear();
    var m = String(tomorrow.getMonth() + 1).padStart(2, '0');
    var d = String(tomorrow.getDate()).padStart(2, '0');
    var h = String(tomorrow.getHours()).padStart(2, '0');
    var min = String(tomorrow.getMinutes()).padStart(2, '0');
    if (customInput) customInput.value = y + '-' + m + '-' + d + 'T' + h + ':' + min;
    document.getElementById('scheduleTimeModal').classList.remove('hidden');
  }

  function closeScheduleTimeModal() {
    document.getElementById('scheduleTimeModal').classList.add('hidden');
    pendingScheduleFileList = null;
  }

  function confirmScheduleWithTime() {
    if (!pendingScheduleFileList || !pendingScheduleFileList.length) { closeScheduleTimeModal(); return; }
    var preset = document.getElementById('scheduleTimePreset').value;
    var customInput = document.getElementById('scheduleTimeCustom');
    var customValue = customInput ? customInput.value : '';
    var scheduledFor = getScheduledForFromPreset(preset, customValue);
    scheduledItems.push({
      id: 'sched-' + Date.now(),
      files: pendingScheduleFileList,
      created_at: new Date().toISOString(),
      scheduledFor: scheduledFor
    });
    saveSchedule();
    renderScheduleList();
    pendingFiles = null;
    pendingScheduleFileList = null;
    updateUploadUI();
    closeScheduleTimeModal();
  }

  function scheduleCurrent() {
    if (!pendingFiles || !pendingFiles.length) return;
    openScheduleTimeModal();
  }

  function processScheduledBatch(files) {
    if (!files || !files.length) return;
    var batchNum = getNextBatchNumber();
    var now = new Date().toISOString();
    files.forEach(function (o, i) {
      var rec = { batchNumber: batchNum, createdAt: now, lastModifiedAt: now, file: o.name || 'image-' + (i + 1), courier: '—', tracking: '—', arrived: '—', arrivalDate: '—', receiver: '—', notes: 'Mock: from scheduled queue' };
      if (o.source) rec.source = o.source;
      sampleRecords.push(rec);
    });
    save();
    refreshAll();
  }

  function processQueue() {
    if (!scheduledItems.length) { alert('No scheduled batches.'); return; }
    var allFiles = [];
    scheduledItems.forEach(function (s) {
      var list = s.files;
      if (!Array.isArray(list)) return;
      for (var j = 0; j < list.length; j++) {
        var item = list[j];
        allFiles.push(typeof item === 'string' ? { name: item, source: '' } : { name: item.name || '', source: item.source || '' });
      }
    });
    if (allFiles.length) processScheduledBatch(allFiles);
    scheduledItems = [];
    saveSchedule();
    renderScheduleList();
    refreshAll();
  }

  function processOneScheduleItem(index) {
    var s = scheduledItems[index];
    if (!s || !Array.isArray(s.files) || !s.files.length) return;
    var files = s.files.map(function (item) {
      return typeof item === 'string' ? { name: item, source: '' } : { name: item.name || '', source: item.source || '' };
    });
    processScheduledBatch(files);
    scheduledItems.splice(index, 1);
    saveSchedule();
    renderScheduleList();
    refreshAll();
  }

  function removeScheduleItem(index) {
    if (index < 0 || index >= scheduledItems.length) return;
    scheduledItems.splice(index, 1);
    saveSchedule();
    renderScheduleList();
  }

  function clearSchedule() {
    if (!scheduledItems.length) return;
    if (!confirm('Clear all scheduled batches?')) return;
    scheduledItems = [];
    saveSchedule();
    renderScheduleList();
  }

  function toggleBatchExpand(jobId) {
    expandedBatchIds[jobId] = !expandedBatchIds[jobId];
    var detailRow = document.querySelector('.batch-detail-row[data-job-id="' + jobId + '"]');
    if (detailRow) detailRow.classList.toggle('hidden', !expandedBatchIds[jobId]);
    var chevron = document.querySelector('.batch-expand-chevron[data-job-id="' + jobId + '"]');
    if (chevron) {
      chevron.textContent = expandedBatchIds[jobId] ? '\u25BC' : '\u25B6';
      chevron.title = expandedBatchIds[jobId] ? 'Collapse details' : 'Expand details';
    }
  }

  function renderBatchProgress() {
    var section = document.getElementById('batchProgressSection');
    var tbody = document.getElementById('batchProgressBody');
    if (!section || !tbody) return;
    if (batchJobs.length === 0) {
      section.classList.add('hidden');
      return;
    }
    section.classList.remove('hidden');
    tbody.innerHTML = '';
    batchJobs.forEach(function (job) {
      var summaryTr = document.createElement('tr');
      summaryTr.className = 'batch-summary-row';
      summaryTr.setAttribute('data-job-id', job.id);
      var statusHtml = '';
      if (job.status === 'processing') {
        statusHtml = '<span class="batch-status batch-status-processing"><span class="upload-spinner batch-spinner" aria-hidden="true"></span> Processing…</span>';
      } else if (job.status === 'complete') {
        statusHtml = '<span class="batch-status batch-status-complete">Done</span>';
      } else {
        statusHtml = '<span class="batch-status batch-status-error">' + escapeHtml(job.errorMessage || 'Failed') + '</span>';
      }
      var imagesText = job.status === 'complete' && job.records
        ? job.records.length + ' / ' + job.imageCount
        : job.imageCount + ' image(s)';
      var batchText = job.status === 'processing'
        ? 'Pending'
        : (job.batchId ? String(job.batchId).slice(0, 8) + '…' : '—');
      var batchTitle = job.batchId ? String(job.batchId) : '';
      var isExpanded = !!expandedBatchIds[job.id];
      var chevron = isExpanded ? '\u25BC' : '\u25B6';
      var expandTitle = isExpanded ? 'Collapse details' : 'Expand details';
      summaryTr.innerHTML =
        '<td class="batch-cell-status">' + statusHtml + '</td>' +
        '<td class="batch-cell-images">' + escapeHtml(imagesText) + '</td>' +
        '<td class="batch-cell-batch" title="' + escapeHtml(batchTitle) + '">' + escapeHtml(batchText) + '</td>' +
        '<td class="batch-cell-expand"><span class="batch-expand-chevron" data-job-id="' + job.id + '" role="button" tabindex="0" title="' + expandTitle + '">' + chevron + '</span></td>';
      (function (jid) {
        summaryTr.addEventListener('click', function () { toggleBatchExpand(jid); });
      })(job.id);
      tbody.appendChild(summaryTr);

      var detailTr = document.createElement('tr');
      detailTr.className = 'batch-detail-row' + (isExpanded ? '' : ' hidden');
      detailTr.setAttribute('data-job-id', job.id);
      var detailTd = document.createElement('td');
      detailTd.colSpan = 4;
      detailTd.className = 'batch-detail-cell';
      if (job.status === 'processing') {
        detailTd.innerHTML = '<p class="batch-detail-placeholder">Processing…</p>';
      } else if (job.status === 'error') {
        detailTd.innerHTML = '<p class="batch-detail-error">' + escapeHtml(job.errorMessage || 'Processing failed') + '</p>';
      } else if (job.status === 'complete' && job.records && job.records.length) {
        var rows = job.records.map(function (r, idx) {
          var fileRaw = (r.file != null) ? String(r.file) : '';
          var fileDisplay = fileRaw ? (fileRaw.indexOf('/') >= 0 ? fileRaw.split('/').pop() : fileRaw) : '—';
          var file = escapeHtml(fileDisplay);
          var fileTitle = fileRaw ? escapeHtml(fileRaw) : '';
          var courier = (r.courier != null) ? escapeHtml(String(r.courier)) : '—';
          var tracking = (r.tracking != null) ? escapeHtml(String(r.tracking)) : '—';
          var arrived = (r.arrived != null) ? escapeHtml(String(r.arrived)) : '—';
          var arrivalDate = (r.arrivalDate != null) ? escapeHtml(String(r.arrivalDate)) : '—';
          var receiverRaw = (r.receiver != null) ? String(r.receiver) : '';
          var receiver = receiverRaw ? escapeHtml(receiverRaw) : '—';
          var notesRaw = (r.notes != null) ? String(r.notes) : '';
          var notes = notesRaw ? escapeHtml(notesRaw) : '—';
          var method = (r.extractionMethod === 'document_ai') ? 'Document AI' : 'OCR';
          var receiverTitle = receiverRaw ? ' title="' + escapeHtml(receiverRaw) + '"' : '';
          var notesTitle = notesRaw ? ' title="' + escapeHtml(notesRaw) + '"' : '';
          var fileTitleAttr = fileTitle ? ' title="' + fileTitle + '"' : '';
          return '<tr><td>' + (idx + 1) + '</td><td class="batch-detail-file"' + fileTitleAttr + '><span class="batch-detail-file-inner">' + file + '</span></td><td class="batch-detail-method">' + escapeHtml(method) + '</td><td>' + courier + '</td><td>' + tracking + '</td><td>' + arrived + '</td><td>' + arrivalDate + '</td><td class="batch-detail-receiver"' + receiverTitle + '><span class="batch-detail-receiver-inner">' + receiver + '</span></td><td class="batch-detail-notes"' + notesTitle + '><span class="batch-detail-notes-inner">' + notes + '</span></td></tr>';
        }).join('');
        detailTd.innerHTML = '<table class="batch-detail-table"><thead><tr><th>#</th><th>File</th><th>Method</th><th>Courier</th><th>Tracking</th><th>Arrived</th><th>Arrival date</th><th>Receiver</th><th>Notes</th></tr></thead><tbody>' + rows + '</tbody></table>';
      } else {
        detailTd.innerHTML = '<p class="batch-detail-placeholder">No records.</p>';
      }
      detailTr.appendChild(detailTd);
      tbody.appendChild(detailTr);
    });
  }

  function clearCompletedBatches() {
    batchJobs = batchJobs.filter(function (j) { return j.status === 'processing'; });
    renderBatchProgress();
    if (batchJobs.length === 0) {
      var section = document.getElementById('batchProgressSection');
      if (section) section.classList.add('hidden');
    }
  }

  function getScheduleItemSummary(s) {
    var list = Array.isArray(s.files) ? s.files : [];
    var fileCount = list.length;
    var sources = {};
    list.forEach(function (item) {
      var src = (item && item.source && String(item.source).trim()) ? String(item.source).trim() : '—';
      sources[src] = true;
    });
    var sourceList = Object.keys(sources);
    var tag = sourceList.length === 1 ? sourceList[0] : (sourceList.length > 1 ? 'Mixed' : '—');
    var created = s.created_at ? s.created_at.slice(0, 16).replace('T', ' ') : '';
    var runAt = formatScheduledFor(s.scheduledFor);
    return { fileCount: fileCount, tag: tag, created: created, runAt: runAt };
  }

  function renderScheduleList() {
    var list = document.getElementById('scheduleList');
    var section = document.getElementById('scheduleSection');
    var countEl = document.getElementById('scheduleCount');
    if (!list) return;
    countEl.textContent = '(' + scheduledItems.length + ')';
    if (scheduledItems.length) section.classList.remove('hidden'); else section.classList.add('hidden');
    list.innerHTML = '';
    scheduledItems.forEach(function (s, i) {
      var li = document.createElement('li');
      var sum = getScheduleItemSummary(s);
      li.className = 'schedule-list-item';
      li.innerHTML =
        '<span class="schedule-item-info">' + (i + 1) + '. <strong>' + escapeHtml(sum.tag) + '</strong> — ' + sum.fileCount + ' image(s) — Run: ' + escapeHtml(sum.runAt) + ' — ' + sum.created + '</span>' +
        '<span class="schedule-item-actions"><button type="button" class="schedule-item-process" title="Process this batch">Process</button><button type="button" class="schedule-item-remove" title="Remove from queue">Remove</button></span>';
      li.querySelector('.schedule-item-process').addEventListener('click', function () { processOneScheduleItem(i); });
      li.querySelector('.schedule-item-remove').addEventListener('click', function () { removeScheduleItem(i); });
      list.appendChild(li);
    });
  }

  function updateUploadUI() {
    var summary = document.getElementById('uploadSummary');
    var wrap = document.getElementById('uploadPreviewWrap');
    var tbody = document.getElementById('uploadPreviewBody');
    var processNowBtn = document.getElementById('processNowBtn');
    var scheduleBtn = document.getElementById('scheduleBtn');
    if (!summary) return;
    pendingPreviewUrls.forEach(function (url) { try { URL.revokeObjectURL(url); } catch (e) {} });
    pendingPreviewUrls = [];
    if (pendingFiles && pendingFiles.length) {
      var files = Array.isArray(pendingFiles) ? pendingFiles : Array.from(pendingFiles);
      summary.textContent = files.length + ' image(s) selected.';
      summary.classList.remove('hidden');
      if (processNowBtn) processNowBtn.disabled = false;
      if (scheduleBtn) scheduleBtn.disabled = false;
      if (wrap && tbody) {
        tbody.innerHTML = '';
        wrap.classList.remove('hidden');
        for (var i = 0; i < files.length; i++) {
          var file = files[i];
          var name = file.name || 'image-' + (i + 1) + '.jpg';
          var isImage = file.type && file.type.indexOf('image/') === 0;
          var url = isImage ? URL.createObjectURL(file) : '';
          if (url) pendingPreviewUrls.push(url);
          var tr = document.createElement('tr');
          var previewTd = document.createElement('td');
          previewTd.className = 'preview-cell' + (url ? ' preview-cell-clickable' : '');
          if (url) {
            var img = document.createElement('img');
            img.src = url;
            img.alt = name;
            img.title = 'Click to view full size';
            previewTd.appendChild(img);
            (function (u) { previewTd.addEventListener('click', function () { openLightbox(u); }); })(url);
          } else {
            previewTd.textContent = '—';
          }
          var nameTd = document.createElement('td');
          nameTd.textContent = name;
          var sourceTd = document.createElement('td');
          var select = document.createElement('select');
          select.className = 'source-select';
          select.innerHTML = '<option value="">—</option><option value="1688">1688</option><option value="taobao">Taobao</option>';
          sourceTd.appendChild(select);
          var actionsTd = document.createElement('td');
          var removeBtn = document.createElement('button');
          removeBtn.type = 'button';
          removeBtn.className = 'btn-remove-preview';
          removeBtn.textContent = 'Remove';
          (function (idx) {
            removeBtn.addEventListener('click', function (e) { e.stopPropagation(); removePendingFile(idx); });
          })(i);
          actionsTd.appendChild(removeBtn);
          tr.appendChild(document.createElement('td')).textContent = String(i + 1);
          tr.appendChild(previewTd);
          tr.appendChild(nameTd);
          tr.appendChild(sourceTd);
          tr.appendChild(actionsTd);
          tbody.appendChild(tr);
        }
      }
    } else {
      summary.classList.add('hidden');
      if (wrap) { wrap.classList.add('hidden'); if (tbody) tbody.innerHTML = ''; }
      if (processNowBtn) processNowBtn.disabled = true;
      if (scheduleBtn) scheduleBtn.disabled = true;
      if (Array.isArray(pendingFiles) && pendingFiles.length === 0) pendingFiles = null;
    }
  }

  function initScheduleTimeModal() {
    var modal = document.getElementById('scheduleTimeModal');
    var preset = document.getElementById('scheduleTimePreset');
    var customWrap = document.getElementById('scheduleTimeCustomWrap');
    var cancelBtn = document.getElementById('scheduleTimeCancel');
    var confirmBtn = document.getElementById('scheduleTimeConfirm');
    if (!modal) return;
    if (preset) preset.addEventListener('change', function () {
      var isCustom = preset.value === 'custom';
      if (customWrap) customWrap.classList.toggle('hidden', !isCustom);
    });
    if (cancelBtn) cancelBtn.addEventListener('click', closeScheduleTimeModal);
    if (confirmBtn) confirmBtn.addEventListener('click', confirmScheduleWithTime);
    modal.addEventListener('click', function (e) {
      if (e.target.id === 'scheduleTimeModal') closeScheduleTimeModal();
    });
  }

  function initUpload() {
    var area = document.getElementById('uploadArea');
    var input = document.getElementById('fileInput');
    if (area && input) {
      area.addEventListener('click', function () { input.click(); });
      area.addEventListener('dragover', function (e) { e.preventDefault(); area.classList.add('dragover'); });
      area.addEventListener('dragleave', function () { area.classList.remove('dragover'); });
      area.addEventListener('drop', function (e) {
        e.preventDefault();
        area.classList.remove('dragover');
        if (e.dataTransfer && e.dataTransfer.files) { pendingFiles = Array.from(e.dataTransfer.files); updateUploadUI(); }
      });
      input.addEventListener('change', function () {
        pendingFiles = input.files ? Array.from(input.files) : [];
        updateUploadUI();
      });
    }
    document.getElementById('processNowBtn').addEventListener('click', processNow);
    document.getElementById('scheduleBtn').addEventListener('click', scheduleCurrent);
    document.getElementById('processQueueBtn').addEventListener('click', processQueue);
    document.getElementById('clearScheduleBtn').addEventListener('click', clearSchedule);
    var clearCompletedBtn = document.getElementById('clearCompletedBatchesBtn');
    if (clearCompletedBtn) clearCompletedBtn.addEventListener('click', clearCompletedBatches);
    renderScheduleList();
  }

  function initPreviewModal() {
    document.getElementById('previewEdit').addEventListener('click', function () { setPreviewEditMode(true); });
    document.getElementById('previewSave').addEventListener('click', savePreviewEdit);
    document.getElementById('previewClose').addEventListener('click', closePreviewModal);
    document.getElementById('previewModal').addEventListener('click', function (e) {
      if (e.target.id === 'previewModal') closePreviewModal();
    });
  }

  function initLightbox() {
    document.getElementById('lightboxClose').addEventListener('click', closeLightbox);
    document.getElementById('imageLightboxModal').addEventListener('click', function (e) {
      if (e.target.id === 'imageLightboxModal') closeLightbox();
    });
  }

  var appInitialized = false;
  var usersPanelInitialized = false;
  var userModalEditId = null;

  function updateHeaderForUser() {
    var token = getToken();
    var usernameEl = document.getElementById('headerUsername');
    var usersTabBtn = document.getElementById('usersTabBtn');
    if (usernameEl) {
      if (token && token.username) {
        usernameEl.textContent = token.username;
        usernameEl.classList.remove('hidden');
      } else {
        usernameEl.textContent = '';
        usernameEl.classList.add('hidden');
      }
    }
    var canManageUsers = token && (
      (token.permissions && (token.permissions.indexOf('users:read') !== -1 || token.permissions.indexOf('users:write') !== -1)) ||
      token.role === 'admin'
    );
    if (usersTabBtn) usersTabBtn.classList.toggle('hidden', !canManageUsers);
    var rolesTabBtn = document.getElementById('rolesTabBtn');
    if (rolesTabBtn) rolesTabBtn.classList.toggle('hidden', !canManageUsers);
  }

  function renderUsersTable() {
    var tbody = document.getElementById('usersTableBody');
    if (!tbody) return;
    function draw(users) {
      tbody.innerHTML = '';
      var token = getToken();
      var currentUserId = token ? token.userId : null;
      (users || []).forEach(function (u) {
        var tr = document.createElement('tr');
        var created = (u.created_at || u.createdAt) ? formatDate(u.created_at || u.createdAt) : '—';
        var roleName = (u.role != null && String(u.role).trim()) ? String(u.role) : '—';
        var isSelf = u.id === currentUserId;
        tr.innerHTML =
          '<td>' + escapeHtml(u.username) + '</td>' +
          '<td>' + escapeHtml(roleName) + '</td>' +
          '<td>' + escapeHtml(created) + '</td>' +
          '<td>' +
          '<button type="button" class="btn-user-edit" data-user-id="' + escapeHtml(u.id) + '">Edit</button>' +
          '<button type="button" class="btn-user-delete" data-user-id="' + escapeHtml(u.id) + '"' + (isSelf ? ' disabled title="Cannot delete yourself"' : '') + '>Delete</button>' +
          '</td>';
        tr.querySelector('.btn-user-edit').addEventListener('click', function () { openUserModal(u.id, u); });
        if (!isSelf) {
          tr.querySelector('.btn-user-delete').addEventListener('click', function () {
            if (confirm('Delete user "' + u.username + '"?')) deleteUser(u.id);
          });
        }
        tbody.appendChild(tr);
      });
    }
    if (API_BASE_URL) {
      apiListUsers().then(draw).catch(function () { draw([]); });
      return;
    }
    draw(loadUsers());
  }

  function openUserModal(editId, userData) {
    userModalEditId = editId || null;
    var titleEl = document.getElementById('userModalTitle');
    var usernameInput = document.getElementById('userModalUsername');
    var passwordInput = document.getElementById('userModalPassword');
    var hintEl = document.getElementById('userModalPasswordHint');
    var roleSelect = document.getElementById('userModalRole');
    if (titleEl) titleEl.textContent = editId ? 'Edit user' : 'Add user';
    if (usernameInput) { usernameInput.value = ''; usernameInput.disabled = !!editId; }
    if (passwordInput) passwordInput.value = '';
    if (hintEl) hintEl.textContent = editId ? '(leave blank to keep current)' : '(required for new user)';
    if (roleSelect) {
      roleSelect.innerHTML = '<option value="">Loading…</option>';
      roleSelect.value = '';
    }
    if (editId && userData) {
      if (usernameInput) usernameInput.value = userData.username || '';
    } else if (editId && !API_BASE_URL) {
      var users = loadUsers();
      var u = users.filter(function (x) { return x.id === editId; })[0];
      if (u && usernameInput) usernameInput.value = u.username;
    }
    if (API_BASE_URL && roleSelect) {
      apiListRoles().then(function (roles) {
        roleSelect.innerHTML = '';
        (roles || []).forEach(function (r) {
          var opt = document.createElement('option');
          opt.value = r.id;
          opt.textContent = r.name || r.id;
          roleSelect.appendChild(opt);
        });
        if (editId && userData && userData.role_id) {
          roleSelect.value = userData.role_id;
        } else if (!editId && roles && roles.length) {
          var userRole = roles.filter(function (r) { return r.name === 'User'; })[0];
          if (userRole) roleSelect.value = userRole.id;
        }
      }).catch(function () {
        roleSelect.innerHTML = '<option value="">Failed to load roles</option>';
      });
    } else if (!API_BASE_URL && roleSelect) {
      roleSelect.innerHTML = '<option value="user">User</option><option value="admin">Admin</option>';
      if (editId && userData) roleSelect.value = userData.role || 'user';
      else roleSelect.value = 'user';
    }
    document.getElementById('userModal').classList.remove('hidden');
  }

  function closeUserModal() {
    userModalEditId = null;
    document.getElementById('userModal').classList.add('hidden');
  }

  function saveUser() {
    var usernameInput = document.getElementById('userModalUsername');
    var passwordInput = document.getElementById('userModalPassword');
    var roleSelect = document.getElementById('userModalRole');
    var username = usernameInput ? usernameInput.value.trim() : '';
    var password = passwordInput ? passwordInput.value : '';
    var roleId = roleSelect ? roleSelect.value : '';
    var role = (roleSelect && roleSelect.value === 'admin') ? 'admin' : 'user';
    if (!username) { alert('Username is required'); return; }
    if (API_BASE_URL) {
      if (userModalEditId) {
        var body = {};
        if (roleId) body.role_id = roleId;
        if (password) body.password = password;
        apiUpdateUser(userModalEditId, body).then(function () {
          closeUserModal();
          renderUsersTable();
        }).catch(function (err) { alert(err.message || 'Update failed'); });
      } else {
        if (!password) { alert('Password is required for new user'); return; }
        if (!roleId) { alert('Please select a role'); return; }
        apiCreateUser({ username: username, password: password, role_id: roleId }).then(function () {
          closeUserModal();
          renderUsersTable();
        }).catch(function (err) { alert(err.message || 'Create failed'); });
      }
      return;
    }
    var users = loadUsers();
    if (userModalEditId) {
      var idx = users.findIndex(function (x) { return x.id === userModalEditId; });
      if (idx === -1) { closeUserModal(); return; }
      var u = users[idx];
      u.role = role;
      if (password) u.password = password;
      users[idx] = u;
    } else {
      if (users.some(function (x) { return x.username === username; })) { alert('Username already exists'); return; }
      if (!password) { alert('Password is required for new user'); return; }
      users.push({
        id: 'user-' + Date.now(),
        username: username,
        password: password,
        role: role,
        createdAt: new Date().toISOString()
      });
    }
    saveUsers(users);
    closeUserModal();
    renderUsersTable();
  }

  function deleteUser(id) {
    if (API_BASE_URL) {
      apiDeleteUser(id).then(function () { renderUsersTable(); }).catch(function (err) { alert(err.message || 'Delete failed'); });
      return;
    }
    var users = loadUsers().filter(function (x) { return x.id !== id; });
    saveUsers(users);
    renderUsersTable();
  }

  function initUsersPanel() {
    var addBtn = document.getElementById('addUserBtn');
    var cancelBtn = document.getElementById('userModalCancel');
    var saveBtn = document.getElementById('userModalSave');
    var modal = document.getElementById('userModal');
    if (addBtn) addBtn.addEventListener('click', function () { openUserModal(null); });
    if (cancelBtn) cancelBtn.addEventListener('click', closeUserModal);
    if (saveBtn) saveBtn.addEventListener('click', saveUser);
    if (modal) modal.addEventListener('click', function (e) { if (e.target.id === 'userModal') closeUserModal(); });
    renderUsersTable();
  }

  var roleModalEditId = null;
  var cachedPermissions = [];

  function renderRolesTable() {
    var tbody = document.getElementById('rolesTableBody');
    if (!tbody) return;
    if (!API_BASE_URL) {
      tbody.innerHTML = '<tr><td colspan="5">Roles are managed via the API.</td></tr>';
      return;
    }
    apiListRoles().then(function (roles) {
      tbody.innerHTML = '';
      (roles || []).forEach(function (r) {
        var tr = document.createElement('tr');
        tr.innerHTML =
          '<td>' + escapeHtml(r.name) + '</td>' +
          '<td>' + escapeHtml(r.description || '—') + '</td>' +
          '<td>' + (r.permission_count != null ? r.permission_count : '—') + '</td>' +
          '<td>' + (r.user_count != null ? r.user_count : '—') + '</td>' +
          '<td>' +
          '<button type="button" class="btn-user-edit" data-role-id="' + escapeHtml(r.id) + '">Edit</button> ' +
          '<button type="button" class="btn-user-delete btn-role-delete" data-role-id="' + escapeHtml(r.id) + '" data-role-name="' + escapeHtml(r.name) + '">Delete</button>' +
          '</td>';
        tr.querySelector('.btn-user-edit').addEventListener('click', function () { openRoleModal(r.id); });
        tr.querySelector('.btn-role-delete').addEventListener('click', function () {
          if (confirm('Delete role "' + r.name + '"?')) deleteRole(r.id, r.name);
        });
        tbody.appendChild(tr);
      });
    }).catch(function () { tbody.innerHTML = '<tr><td colspan="5">Failed to load roles.</td></tr>'; });
  }

  function openRoleModal(editId, roleData) {
    roleModalEditId = editId || null;
    var titleEl = document.getElementById('roleModalTitle');
    var nameInput = document.getElementById('roleModalName');
    var descInput = document.getElementById('roleModalDescription');
    var permContainer = document.getElementById('roleModalPermissions');
    if (titleEl) titleEl.textContent = editId ? 'Edit role' : 'Add role';
    if (nameInput) { nameInput.value = ''; nameInput.disabled = false; }
    if (descInput) descInput.value = '';
    if (permContainer) permContainer.innerHTML = '<p class="permissions-loading">Loading permissions…</p>';
    if (editId && roleData) {
      if (nameInput) nameInput.value = roleData.name || '';
      if (descInput) descInput.value = roleData.description || '';
    }
    function fillPermissions(permissions, selectedIds) {
      if (!permContainer) return;
      permContainer.innerHTML = '';
      selectedIds = selectedIds || [];
      (permissions || []).forEach(function (p) {
        var label = document.createElement('label');
        label.className = 'permission-checkbox-label';
        var cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.value = p.id;
        cb.checked = selectedIds.indexOf(p.id) !== -1;
        cb.className = 'permission-cb';
        label.appendChild(cb);
        label.appendChild(document.createTextNode(' ' + (p.code || p.id) + (p.description ? ' — ' + p.description : '')));
        permContainer.appendChild(label);
      });
    }
    apiListPermissions().then(function (permissions) {
      cachedPermissions = permissions || [];
      if (editId) {
        apiGetRole(editId).then(function (role) {
          var selectedIds = (role.permissions || []).map(function (p) { return p.id; });
          if (nameInput) nameInput.value = role.name || '';
          if (descInput) descInput.value = role.description || '';
          fillPermissions(cachedPermissions, selectedIds);
        }).catch(function () {
          permContainer.innerHTML = '<p class="permissions-error">Failed to load role.</p>';
        });
      } else {
        fillPermissions(cachedPermissions, []);
      }
    }).catch(function () {
      if (permContainer) permContainer.innerHTML = '<p class="permissions-error">Failed to load permissions.</p>';
    });
    document.getElementById('roleModal').classList.remove('hidden');
  }

  function closeRoleModal() {
    roleModalEditId = null;
    document.getElementById('roleModal').classList.add('hidden');
  }

  function saveRole() {
    var nameInput = document.getElementById('roleModalName');
    var descInput = document.getElementById('roleModalDescription');
    var permContainer = document.getElementById('roleModalPermissions');
    var name = nameInput ? nameInput.value.trim() : '';
    var description = descInput ? descInput.value.trim() : null;
    if (!name) { alert('Name is required'); return; }
    var permissionIds = [];
    if (permContainer) {
      permContainer.querySelectorAll('.permission-cb:checked').forEach(function (cb) {
        if (cb.value) permissionIds.push(cb.value);
      });
    }
    if (roleModalEditId) {
      apiUpdateRole(roleModalEditId, { name: name, description: description || '', permission_ids: permissionIds }).then(function () {
        closeRoleModal();
        renderRolesTable();
      }).catch(function (err) { alert(err.message || 'Update failed'); });
    } else {
      apiCreateRole({ name: name, description: description || '', permission_ids: permissionIds }).then(function () {
        closeRoleModal();
        renderRolesTable();
      }).catch(function (err) { alert(err.message || 'Create failed'); });
    }
  }

  function deleteRole(id, name) {
    apiDeleteRole(id).then(function () {
      renderRolesTable();
    }).catch(function (err) {
      alert(err.message || (err.detail && (typeof err.detail === 'string' ? err.detail : err.detail.detail || JSON.stringify(err.detail))) || 'Delete failed');
    });
  }

  function initRolesPanel() {
    var addBtn = document.getElementById('addRoleBtn');
    var cancelBtn = document.getElementById('roleModalCancel');
    var saveBtn = document.getElementById('roleModalSave');
    var modal = document.getElementById('roleModal');
    if (addBtn) addBtn.addEventListener('click', function () { openRoleModal(null); });
    if (cancelBtn) cancelBtn.addEventListener('click', closeRoleModal);
    if (saveBtn) saveBtn.addEventListener('click', saveRole);
    if (modal) modal.addEventListener('click', function (e) { if (e.target.id === 'roleModal') closeRoleModal(); });
    renderRolesTable();
  }

  function init() {
    if (!getToken()) {
      showLogin();
      initLoginForm();
      return;
    }
    showApp();
    updateHeaderForUser();
    if (!appInitialized) {
      appInitialized = true;
      document.getElementById('logoutBtn').addEventListener('click', function () {
        clearToken();
        showLogin();
      });
      initTabs();
      initFilter();
      initSort();
      initColumnFilters();
      initRowActionDropdown();
      initCustomizeColumns();
      initRowDetailsPopover();
      initScheduleTimeModal();
      initExport();
      initRecordsSelection();
      initUpload();
      initPreviewModal();
      initLightbox();
    }
    var token = getToken();
    var canManageUsers = token && (
      (token.permissions && (token.permissions.indexOf('users:read') !== -1 || token.permissions.indexOf('users:write') !== -1)) ||
      token.role === 'admin'
    );
    if (canManageUsers && !usersPanelInitialized) {
      usersPanelInitialized = true;
      initUsersPanel();
      initRolesPanel();
    }
    if (API_BASE_URL) fetchRecordsThen(applyFilter);
    else applyFilter();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
