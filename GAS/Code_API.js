function doGet(e) {
  return handleRequest_(e);
}

function doPost(e) {
  return handleRequest_(e);
}

function handleRequest_(e) {
  try {
    var request = parseRequest_(e);
    var action = request.action;
    if (!action) throw new Error("Missing action");
    var data = routeAction_(action, request);
    return jsonOutput_(data, request.callback);
  } catch (err) {
    return jsonOutput_({
      ok: false,
      message: err.message || String(err),
      stack: err.stack || ""
    }, e && e.parameter && e.parameter.callback);
  }
}

function parseRequest_(e) {
  var params = Object.assign({}, (e && e.parameter) || {});
  if (e && e.postData && e.postData.contents) {
    var body = safeJsonParse_(e.postData.contents, null);
    if (body) params = Object.assign(params, body);
  }
  return params;
}

function jsonOutput_(data, callback) {
  var payload = JSON.stringify(Object.assign({ ok: true }, data || {}));
  if (callback) {
    return ContentService
      .createTextOutput(String(callback) + "(" + payload + ");")
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService
    .createTextOutput(payload)
    .setMimeType(ContentService.MimeType.JSON);
}

function routeAction_(action, request) {
  if (action === "login") return login_(request);
  if (action === "getSettings") return { settings: getSettingsObject_() };
  if (action === "searchCertificate") return searchCertificate_(request);
  if (action === "getQuestions") return getQuestions_(request);
  if (action === "checkStatus") return checkStatus_(request);
  if (action === "submitResponse") return submitResponse_(request);
  if (action === "getDashboard") {
    requireRole_(request, ["admin", "staff"]);
    return getDashboard_();
  }
  if (action === "getCertificates") {
    requireRole_(request, ["admin", "staff"]);
    return { certificates: getCertificatesWithStatus_() };
  }
  if (action === "importCertificates") {
    requireRole_(request, ["admin", "staff"]);
    return withLock_(function() { return importCertificates_(request); });
  }
  if (action === "saveCertificate") {
    requireRole_(request, ["admin", "staff"]);
    return withLock_(function() { return { certificate: saveCertificateInternal_(request.certificate || {}) }; });
  }
  if (action === "deleteCertificate") {
    requireRole_(request, ["admin", "staff"]);
    return withLock_(function() { return deleteCertificate_(request); });
  }
  if (action === "generateCertificate") {
    requireRole_(request, ["admin", "staff"]);
    return withLock_(function() { return generateCertificate_(request); });
  }
  if (action === "generateAll") {
    requireRole_(request, ["admin", "staff"]);
    return withLock_(generateAll_);
  }
  if (action === "regenerateCertificateNumbers") {
    requireRole_(request, ["admin", "staff"]);
    return withLock_(regenerateCertificateNumbers_);
  }
  if (action === "saveQuestion") {
    requireRole_(request, ["admin", "staff"]);
    return withLock_(function() { return { question: saveQuestion_(request.question || {}) }; });
  }
  if (action === "deleteQuestion") {
    requireRole_(request, ["admin", "staff"]);
    return withLock_(function() { return deleteQuestion_(request.questionId); });
  }
  if (action === "getResults") {
    requireRole_(request, ["admin", "staff"]);
    return getResults_();
  }
  if (action === "saveSettings") {
    requireRole_(request, ["admin"]);
    return withLock_(function() { return { settings: saveSettingsObject_(request.settings || {}) }; });
  }
  if (action === "getUsers") {
    requireRole_(request, ["admin"]);
    return { users: readSheetAsObjects_(SHEET_NAMES.USERS) };
  }
  if (action === "saveUser") {
    requireRole_(request, ["admin"]);
    return withLock_(function() { return saveUser_(request.user || {}); });
  }
  throw new Error("Unknown action: " + action);
}

function login_(request) {
  var role = String(request.role || "").trim();
  var password = String(request.password || "");
  var users = readSheetAsObjects_(SHEET_NAMES.USERS);
  var user = users.find(function(row) {
    return String(row.role) === role && String(row.password) === password;
  });
  if (!user) throw new Error("role หรือ password ไม่ถูกต้อง");
  return {
    user: {
      role: user.role,
      displayName: user.displayName,
      token: makeAuthToken_(user.role, user.password)
    }
  };
}

function requireRole_(request, allowedRoles) {
  var auth = request.auth;
  if (typeof auth === "string") auth = safeJsonParse_(auth, {});
  auth = auth || {};
  var role = String(auth.role || "");
  if (allowedRoles.indexOf(role) === -1) throw new Error("ไม่มีสิทธิ์ใช้งาน action นี้");
  var users = readSheetAsObjects_(SHEET_NAMES.USERS);
  var user = users.find(function(row) { return String(row.role) === role; });
  if (!user) throw new Error("ไม่พบผู้ใช้");
  if (String(auth.token || "") !== makeAuthToken_(user.role, user.password)) {
    throw new Error("session หมดอายุหรือไม่ถูกต้อง กรุณา login ใหม่");
  }
  return user;
}

function makeAuthToken_(role, password) {
  var props = PropertiesService.getScriptProperties();
  var secret = props.getProperty("SESSION_SECRET");
  if (!secret) {
    secret = Utilities.getUuid();
    props.setProperty("SESSION_SECRET", secret);
  }
  var raw = [role, password, secret].join("|");
  var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, raw);
  return Utilities.base64EncodeWebSafe(digest);
}

function getQuestions_(request) {
  var rows = getCachedObjects_(SHEET_NAMES.QUESTIONS, "questions", 300);
  if (!parseBool_(request.includeInactive)) {
    rows = rows.filter(function(row) { return String(row.active).toLowerCase() !== "false"; });
  }
  rows.sort(function(a, b) { return Number(a.orderNo || 0) - Number(b.orderNo || 0); });
  return { questions: rows };
}

function searchCertificate_(request) {
  var name = String(request.fullName || "").toLowerCase().trim();
  var school = String(request.school || "").toLowerCase().trim();
  var group = String(request.group || "").toLowerCase().trim();
  var rows = getCertificatesWithStatus_();
  var filtered = rows.filter(function(row) {
    var okName = !name || String(row.fullName || "").toLowerCase().indexOf(name) !== -1;
    var okSchool = !school || String(row.school || "").toLowerCase().indexOf(school) !== -1;
    var okGroup = !group || String(row.group || "").toLowerCase() === group;
    return okName && okSchool && okGroup;
  });
  return { certificates: filtered.slice(0, 100) };
}

function getCertificatesWithStatus_() {
  var rows = getCachedObjects_(SHEET_NAMES.CERTIFICATES, "certificates", 120);
  var responseMap = responseMapByCertNo_();
  return rows.map(function(row) {
    var copy = Object.assign({}, row);
    copy.status = computeStatus_(copy, responseMap[copy.certNo]);
    copy.dateGroupText = formatThaiDate_(copy.dateGroup);
    return copy;
  });
}

function responseMapByCertNo_() {
  var map = {};
  readSheetAsObjects_(SHEET_NAMES.RESPONSES).forEach(function(row) {
    map[String(row.certNo)] = row;
  });
  return map;
}

function computeStatus_(certificate, response) {
  if (response) return STATUS.READY;
  return certificate.status || STATUS.WAIT;
}

function checkStatus_(request) {
  var certNo = String(request.certNo || "").trim();
  var cert = getCertificateByCertNo_(certNo);
  if (!cert) throw new Error("ไม่พบเกียรติบัตรเลขที่ " + certNo);
  var response = responseMapByCertNo_()[certNo];
  cert.status = computeStatus_(cert, response);
  cert.dateGroupText = formatThaiDate_(cert.dateGroup);
  return {
    hasResponse: Boolean(response),
    status: cert.status,
    certificate: cert
  };
}

function submitResponse_(request) {
  return withLock_(function() {
    var certNo = String(request.certNo || "").trim();
    var answers = request.answers || {};
    if (typeof answers === "string") answers = safeJsonParse_(answers, {});
    var cert = getCertificateByCertNo_(certNo);
    if (!cert) throw new Error("ไม่พบเกียรติบัตรเลขที่ " + certNo);
    if (!answers || Object.keys(answers).length === 0) throw new Error("ไม่พบคำตอบแบบประเมิน");
    if (responseMapByCertNo_()[certNo]) throw new Error("ส่งแบบประเมินไปแล้ว ไม่สามารถส่งซ้ำได้");
    validateRequiredAnswers_(answers);
    validateTrainingGroup_(cert, answers);
    appendObject_(SHEET_NAMES.RESPONSES, {
      timestamp: nowText_(),
      certNo: cert.certNo,
      fullName: cert.fullName,
      school: cert.school,
      answersJSON: JSON.stringify(answers)
    });
    cert.status = STATUS.READY;
    writeObjectToRow_(SHEET_NAMES.CERTIFICATES, cert._rowIndex, cert);
    clearCache_();
    cert.dateGroupText = formatThaiDate_(cert.dateGroup);
    return { certificate: cert, status: cert.status };
  });
}

function validateRequiredAnswers_(answers) {
  var questions = readSheetAsObjects_(SHEET_NAMES.QUESTIONS).filter(function(q) {
    return String(q.active).toLowerCase() !== "false";
  });
  questions.forEach(function(q) {
    if (parseBool_(q.required) && !String(answers[q.questionId] || "").trim()) {
      throw new Error("กรุณาตอบคำถามที่จำเป็น: " + q.questionText);
    }
  });
}

function validateTrainingGroup_(cert, answers) {
  var certGroup = String(cert.group || "").trim();
  if (!certGroup) return;
  var questions = readSheetAsObjects_(SHEET_NAMES.QUESTIONS).filter(function(q) {
    return q.questionType === "radio" && String(q.active).toLowerCase() !== "false";
  });
  var matched = questions.find(function(q) {
    var text = [q.questionText, q.category, q.section].join(" ");
    var choices = parseChoices_(q.choices);
    var relatedText = /อบรม|ความฉลาดรู้|กลุ่ม/i.test(text);
    var hasGroupChoice = choices.some(function(choice) {
      return choice.value === certGroup || choice.label === certGroup;
    });
    return answers[q.questionId] && (relatedText || hasGroupChoice);
  });
  if (matched && String(answers[matched.questionId]).trim() !== certGroup) {
    throw new Error("เลือกกลุ่มผู้อบรมไม่ถูกต้อง ต้องตรงกับ " + certGroup);
  }
}

function parseChoices_(text) {
  return String(text || "").split("|").map(function(raw) {
    var parts = raw.split("=");
    var value = String(parts.shift() || "").trim();
    var label = parts.length ? parts.join("=").trim() : value;
    return { value: value, label: label };
  }).filter(function(choice) { return choice.value || choice.label; });
}

function getCertificateByCertNo_(certNo) {
  return readSheetAsObjects_(SHEET_NAMES.CERTIFICATES).find(function(row) {
    return String(row.certNo) === String(certNo);
  });
}

function saveCertificateInternal_(input) {
  var certificates = readSheetAsObjects_(SHEET_NAMES.CERTIFICATES);
  var settings = getSettingsObject_();
  var rowIndex = Number(input._rowIndex || 0);
  var old = rowIndex ? certificates.find(function(row) { return Number(row._rowIndex) === rowIndex; }) : null;
  var runNo = input.runNo || (old && old.runNo) || nextRunNo_(certificates);
  var certNo = String(input.certNo || (old && old.certNo) || buildCertNo_(runNo, settings)).trim();
  if (!certNo) certNo = buildCertNo_(runNo, settings);
  var duplicate = certificates.find(function(row) {
    return String(row.certNo) === certNo && (!old || Number(row._rowIndex) !== Number(old._rowIndex));
  });
  if (duplicate) throw new Error("certNo ซ้ำ: " + certNo);
  var object = {
    runNo: runNo,
    certNo: certNo,
    fullName: String(input.fullName || "").trim(),
    school: String(input.school || "").trim(),
    group: String(input.group || "").trim(),
    dateGroup: input.dateGroup || "",
    status: input.status || (old && old.status) || STATUS.WAIT,
    fileUrl: input.fileUrl || (old && old.fileUrl) || "",
    createdAt: (old && old.createdAt) || nowText_()
  };
  if (!object.fullName) throw new Error("กรุณาระบุชื่อ-นามสกุล");
  if (old) {
    writeObjectToRow_(SHEET_NAMES.CERTIFICATES, old._rowIndex, object);
    syncResponsesForCertificate_(old, object);
  } else {
    appendObject_(SHEET_NAMES.CERTIFICATES, object);
  }
  clearCache_();
  return object;
}

function syncResponsesForCertificate_(oldCert, newCert) {
  var responses = readSheetAsObjects_(SHEET_NAMES.RESPONSES);
  responses.forEach(function(response) {
    if (String(response.certNo) === String(oldCert.certNo)) {
      response.certNo = newCert.certNo;
      response.fullName = newCert.fullName;
      response.school = newCert.school;
      writeObjectToRow_(SHEET_NAMES.RESPONSES, response._rowIndex, response);
    }
  });
}

function importCertificates_(request) {
  var rows = request.certificates || [];
  if (typeof rows === "string") rows = safeJsonParse_(rows, []);
  if (!Array.isArray(rows)) throw new Error("รูปแบบ import ไม่ถูกต้อง");
  var saved = rows.map(function(row) {
    return saveCertificateInternal_(normalizeImportCertificate_(row));
  });
  clearCache_();
  return { imported: saved.length };
}

function normalizeImportCertificate_(row) {
  return {
    runNo: row.runNo || row["ลำดับ"] || "",
    certNo: row.certNo || row["เลขที่"] || "",
    fullName: row.fullName || row["ชื่อ-นามสกุล"] || row.name || "",
    school: row.school || row["โรงเรียน"] || "",
    group: row.group || row["กลุ่ม"] || "",
    dateGroup: row.dateGroup || row["วันที่อบรม"] || "",
    status: row.status || STATUS.WAIT,
    fileUrl: row.fileUrl || ""
  };
}

function deleteCertificate_(request) {
  var certNo = String(request.certNo || "").trim();
  var cert = getCertificateByCertNo_(certNo);
  if (!cert) throw new Error("ไม่พบ certNo " + certNo);
  deleteRowsDescending_(SHEET_NAMES.CERTIFICATES, [cert._rowIndex]);
  var deletedResponses = 0;
  if (parseBool_(request.deleteResponses)) {
    var responseRows = readSheetAsObjects_(SHEET_NAMES.RESPONSES)
      .filter(function(row) { return String(row.certNo) === certNo; })
      .map(function(row) { return row._rowIndex; });
    deletedResponses = responseRows.length;
    if (responseRows.length) deleteRowsDescending_(SHEET_NAMES.RESPONSES, responseRows);
  }
  clearCache_();
  return { deleted: true, deletedResponses: deletedResponses };
}

function generateCertificate_(request) {
  var certNo = String(request.certNo || "").trim();
  var cert = getCertificateByCertNo_(certNo);
  if (!cert) throw new Error("ไม่พบ certNo " + certNo);
  var response = responseMapByCertNo_()[certNo];
  cert.status = response ? STATUS.READY : STATUS.WAIT;
  writeObjectToRow_(SHEET_NAMES.CERTIFICATES, cert._rowIndex, cert);
  clearCache_();
  return { certificate: cert, previewMode: "html-browser-render" };
}

function generateAll_() {
  var responses = responseMapByCertNo_();
  var certificates = readSheetAsObjects_(SHEET_NAMES.CERTIFICATES);
  certificates.forEach(function(cert) {
    cert.status = responses[cert.certNo] ? STATUS.READY : STATUS.WAIT;
    writeObjectToRow_(SHEET_NAMES.CERTIFICATES, cert._rowIndex, cert);
  });
  clearCache_();
  return { generated: certificates.length, previewMode: "html-browser-render" };
}

function regenerateCertificateNumbers_() {
  var settings = getSettingsObject_();
  var start = Number(settings.startNumber || 1);
  var certificates = readSheetAsObjects_(SHEET_NAMES.CERTIFICATES);
  certificates.sort(function(a, b) {
    return Number(a.runNo || 0) - Number(b.runNo || 0) || Number(a._rowIndex) - Number(b._rowIndex);
  });
  certificates.forEach(function(cert, index) {
    var old = Object.assign({}, cert);
    cert.runNo = start + index;
    cert.certNo = buildCertNo_(cert.runNo, settings);
    writeObjectToRow_(SHEET_NAMES.CERTIFICATES, cert._rowIndex, cert);
    syncResponsesForCertificate_(old, cert);
  });
  clearCache_();
  return { regenerated: certificates.length };
}

function saveQuestion_(input) {
  var questions = readSheetAsObjects_(SHEET_NAMES.QUESTIONS);
  var rowIndex = Number(input._rowIndex || 0);
  var old = rowIndex ? questions.find(function(row) { return Number(row._rowIndex) === rowIndex; }) : null;
  var maxOrder = questions.reduce(function(max, q) { return Math.max(max, Number(q.orderNo) || 0); }, 0);
  var questionId = String(input.questionId || (old && old.questionId) || ("Q" + padNumber_(questions.length + 1, 3))).trim();
  var duplicate = questions.find(function(row) {
    return String(row.questionId) === questionId && (!old || Number(row._rowIndex) !== Number(old._rowIndex));
  });
  if (duplicate) throw new Error("questionId ซ้ำ: " + questionId);
  var question = {
    questionId: questionId,
    part: input.part || "part2",
    section: input.section || "",
    category: input.category || "",
    questionText: input.questionText || "",
    questionType: input.questionType || "rating",
    choices: input.choices || "",
    required: String(input.required || "true"),
    orderNo: input.orderNo || (maxOrder + 1),
    active: String(input.active || "true")
  };
  if (!question.questionText) throw new Error("กรุณาระบุ questionText");
  if (old) writeObjectToRow_(SHEET_NAMES.QUESTIONS, old._rowIndex, question);
  else appendObject_(SHEET_NAMES.QUESTIONS, question);
  clearCache_();
  return question;
}

function deleteQuestion_(questionId) {
  var questions = readSheetAsObjects_(SHEET_NAMES.QUESTIONS);
  var question = questions.find(function(row) { return String(row.questionId) === String(questionId); });
  if (!question) throw new Error("ไม่พบ questionId " + questionId);
  question.active = "false";
  writeObjectToRow_(SHEET_NAMES.QUESTIONS, question._rowIndex, question);
  clearCache_();
  return { deleted: true, softDelete: true };
}

function getDashboard_() {
  var certificates = getCertificatesWithStatus_();
  var responses = readSheetAsObjects_(SHEET_NAMES.RESPONSES);
  var results = getResults_().results;
  var means = (results.part2 || []).map(function(row) { return Number(row.mean); }).filter(function(value) { return !isNaN(value); });
  var avg = means.length ? round2_(means.reduce(function(sum, value) { return sum + value; }, 0) / means.length) : "";
  return {
    dashboard: {
      totalCertificates: certificates.length,
      totalResponses: responses.length,
      readyToDownload: certificates.filter(function(row) { return row.status === STATUS.READY; }).length,
      notEvaluated: certificates.filter(function(row) { return row.status === STATUS.WAIT; }).length,
      avgScore: avg,
      avgInterpret: avg ? interpretRating_(avg) : ""
    }
  };
}

function getResults_() {
  var questions = readSheetAsObjects_(SHEET_NAMES.QUESTIONS).filter(function(q) {
    return String(q.active).toLowerCase() !== "false";
  });
  var qMap = {};
  questions.forEach(function(q) { qMap[q.questionId] = q; });
  var responses = readSheetAsObjects_(SHEET_NAMES.RESPONSES).map(function(row) {
    row.answers = safeJsonParse_(row.answersJSON, {});
    return row;
  });
  var part1 = {};
  var part2 = [];
  var part3 = [];
  questions.forEach(function(q) {
    var values = responses.map(function(r) { return r.answers[q.questionId]; }).filter(function(value) {
      return value !== undefined && value !== null && String(value).trim() !== "";
    });
    if (q.questionType === "radio" && q.part === "part1") {
      var total = values.length || 1;
      var counts = {};
      values.forEach(function(value) {
        counts[value] = (counts[value] || 0) + 1;
      });
      part1[q.questionText] = Object.keys(counts).map(function(choice) {
        return {
          choice: choice,
          count: counts[choice],
          percent: round2_(counts[choice] * 100 / total)
        };
      });
    }
    if (q.questionType === "rating") {
      var nums = values.map(function(value) { return Number(value); }).filter(function(value) { return !isNaN(value); });
      var mean = nums.length ? nums.reduce(function(sum, value) { return sum + value; }, 0) / nums.length : 0;
      part2.push({
        questionId: q.questionId,
        questionText: q.questionText,
        count: nums.length,
        mean: nums.length ? round2_(mean) : "",
        sd: nums.length > 1 ? round2_(sampleSd_(nums, mean)) : "",
        interpret: nums.length ? interpretRating_(mean) : ""
      });
    }
    if (q.questionType === "textarea") {
      part3.push({
        questionId: q.questionId,
        questionText: q.questionText,
        answers: values
      });
    }
  });
  return {
    results: {
      totalResponses: responses.length,
      part1: part1,
      part2: part2,
      part3: part3
    }
  };
}

function sampleSd_(values, mean) {
  var variance = values.reduce(function(sum, value) {
    return sum + Math.pow(value - mean, 2);
  }, 0) / (values.length - 1);
  return Math.sqrt(variance);
}

function round2_(value) {
  return Math.round(Number(value) * 100) / 100;
}

function interpretRating_(value) {
  var score = Number(value);
  if (score >= 4.51) return "มากที่สุด";
  if (score >= 3.51) return "มาก";
  if (score >= 2.51) return "ปานกลาง";
  if (score >= 1.51) return "น้อย";
  return "น้อยที่สุด";
}

function saveUser_(input) {
  var role = String(input.role || "").trim();
  if (!role) throw new Error("กรุณาระบุ role");
  var users = readSheetAsObjects_(SHEET_NAMES.USERS);
  var old = users.find(function(row) { return String(row.role) === role; });
  var user = {
    role: role,
    password: String(input.password || ""),
    displayName: String(input.displayName || "")
  };
  if (!user.password) throw new Error("กรุณาระบุ password");
  if (old) writeObjectToRow_(SHEET_NAMES.USERS, old._rowIndex, user);
  else appendObject_(SHEET_NAMES.USERS, user);
  return { user: { role: user.role, displayName: user.displayName } };
}
