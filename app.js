(function () {
  "use strict";
  // Contacto. WHATSAPP_NUMBER: número real de Littium en formato 52XXXXXXXXXX (vacío = el cliente elige el chat).
  var WHATSAPP_NUMBER = "";
  var EMAIL = "Ventas@littium.com";

  // Estilo fijo para que todas las imágenes salgan consistentes (foto de catálogo de joyería).
  // Nota: el modelo gratuito interpreta frases negativas ("sin persona") al revés, así que no se usan.
  var STYLE_SUFFIX = "jewelry catalog still life, soft studio lighting, macro photography, photorealistic, high detail, sharp focus";
  var ATTEMPT_TIMEOUT = 45000;   // ms por intento
  var TOTAL_DEADLINE = 80000;    // ms en total antes de mostrar la imagen de respaldo
  var MAX_ATTEMPTS = 3;

  var EXAMPLES = [
    "Foto realista de un anillo de compromiso de oro con un diamante talla brillante en montura de platino.",
    "Imagen hiperrealista de una argolla de oro amarillo con piedras de color y pequeños diamantes.",
    "Foto de unos aretes de platino con diamantes redondos y un diseño minimalista.",
    "Imagen de un dije con un zafiro azul profundo en bisel de oro.",
    "Imagen de una argolla de oro con piedras incrustadas y acabado pulido.",
    "Foto realista de un dije de esmeralda en platino que resalte su verde intenso y su fino trabajo.",
    "Imagen de un anillo de compromiso con diamante y halo en oro blanco.",
    "Foto de unos aretes de oro con rubíes en forma de gota y detalles delicados.",
    "Imagen hiperrealista de un anillo de compromiso de platino con diamante solitario y banda delgada.",
    "Imagen de un dije con una piedra redonda al centro, rodeada de pequeños diamantes en oro.",
    "Foto de un par de argollas de oro amarillo, una con diamantes y otra lisa y pulida.",
    "Imagen de unos aretes de diamante en platino que resalten su brillo y precisión."
  ];

  // Traducción ligera de términos de joyería (el modelo entiende mejor el inglés). [regex, valor, categoría]
  var DICT = [
    [/anillos? de compromiso/, "engagement ring", "piece"], [/argollas? de matrimonio|par de argollas/, "pair of wedding bands", "piece"], [/argollas?/, "wedding band", "piece"],
    [/churumbelas?/, "eternity band", "piece"], [/dijes?|colgantes?/, "pendant charm on a fine chain", "piece"], [/collar(es)?/, "necklace", "piece"],
    [/aretes?|pendientes?|aros?/, "pair of earrings", "piece"], [/anillos?/, "ring", "piece"],
    [/oro blanco/, "white gold", "metal"], [/oro rosa/, "rose gold", "metal"], [/oro amarillo/, "yellow gold", "metal"], [/platino/, "platinum", "metal"],
    [/\boro\b/, "gold", "metal"], [/plata/, "silver", "metal"], [/titanio/, "titanium", "metal"],
    [/zafiros?/, "sapphire", "stone"], [/talla esmeralda/, "emerald cut", "shape"], [/esmeraldas?/, "emerald", "stone"], [/rub[ií]e?s?/, "ruby", "stone"],
    [/aguamarinas?/, "aquamarine", "stone"], [/morganitas?/, "morganite", "stone"], [/perlas?/, "pearl", "stone"], [/diamantes?|brillantes?/, "diamond", "stone"],
    [/ovalad[oa]|\boval\b/, "oval cut", "shape"], [/\bpera\b|gota/, "pear shape", "shape"], [/princesa/, "princess cut", "shape"], [/coj[ií]n/, "cushion cut", "shape"],
    [/marquesa/, "marquise cut", "shape"], [/redond[oa]/, "round brilliant cut", "shape"],
    [/\bhalo\b/, "halo setting", "setting"], [/pav[eé]/, "pave band", "setting"], [/solitario/, "solitaire setting", "setting"], [/tres piedras/, "three stone setting", "setting"], [/bisel/, "bezel setting", "setting"],
    [/vintage|antigu[oa]/, "vintage", "style"], [/minimalista/, "minimalist", "style"], [/moderno/, "modern", "style"], [/delgad[oa]|fin[oa]/, "thin band", "other"],
    [/grues[oa]|anch[oa]/, "wide band", "other"], [/pulid[oa]/, "polished finish", "other"], [/mate\b/, "matte finish", "other"],
    [/(\d+(?:[.,]\d+)?)\s*(quilates?|ct)/, function (m) { return m[1].replace(",", ".") + " carat"; }, "carat"]
  ];

  var $ = function (s) { return document.querySelector(s); };
  var promptEl = $("#prompt"), countEl = $("#count"), genBtn = $("#genBtn");
  var state = { prompt: "", imageUrl: "", blobUrl: "", fallback: false, busy: false };
  window.__ai = state;

  // ---- Menú móvil
  var burger = $("#burger"), nav = $("#mainNav");
  burger.addEventListener("click", function () {
    var open = nav.classList.toggle("open");
    burger.setAttribute("aria-expanded", String(open));
  });
  nav.addEventListener("click", function (e) { if (e.target.tagName === "A") { nav.classList.remove("open"); burger.setAttribute("aria-expanded", "false"); } });

  // ---- Ejemplos (carrusel)
  var track = $("#track");
  EXAMPLES.forEach(function (t) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "slide";
    b.innerHTML = "“" + t.replace(/\.$/, "") + ".”<small>Usar este ejemplo</small>";
    b.addEventListener("click", function () { useExample(t); });
    track.appendChild(b);
  });
  function step() { var s = track.querySelector(".slide"); return s ? s.getBoundingClientRect().width + parseFloat(getComputedStyle(track).columnGap || 30) : 283; }
  $("#prevBtn").addEventListener("click", function () { track.scrollBy({ left: -step(), behavior: "smooth" }); });
  $("#nextBtn").addEventListener("click", function () {
    if (track.scrollLeft + track.clientWidth >= track.scrollWidth - 4) track.scrollTo({ left: 0, behavior: "smooth" });
    else track.scrollBy({ left: step(), behavior: "smooth" });
  });
  function useExample(t) {
    promptEl.value = t;
    updateCount();
    document.getElementById("disenador-ia").scrollIntoView({ behavior: "smooth", block: "start" });
    setTimeout(function () { promptEl.focus({ preventScroll: true }); }, 450);
  }
  $("#randomBtn").addEventListener("click", function () {
    promptEl.value = EXAMPLES[Math.floor(Math.random() * EXAMPLES.length)];
    updateCount();
    promptEl.focus();
  });
  function updateCount() { countEl.textContent = promptEl.value.length + " / 1500"; }
  promptEl.addEventListener("input", updateCount);

  // ---- Galería "Conoce nuestro trabajo" (fotos de Littium)
  var grid = $("#workGrid");
  for (var i = 1; i <= 10; i++) {
    var a = document.createElement("a");
    a.href = "https://littium.com";
    a.target = "_blank";
    a.rel = "noopener";
    a.innerHTML = '<img src="img/obra' + i + '.jpg" alt="Pieza de Littium" loading="lazy">';
    grid.appendChild(a);
  }

  // ---- Construcción del prompt
  function selectsSpanish() {
    var out = [];
    document.querySelectorAll(".selects select[data-k]").forEach(function (s) {
      if (s.value) out.push(s.options[s.selectedIndex].text);
    });
    return out;
  }
  function buildPrompt(user) {
    var c = { piece: [], metal: [], stone: [], shape: [], setting: [], style: [], carat: [], other: [] };
    var add = function (k, v) { if (v && c[k].indexOf(v) < 0) c[k].push(v); };
    document.querySelectorAll(".selects select[data-k]").forEach(function (s) { if (s.value) add(s.dataset.k, s.value); });
    var low = user.toLowerCase();
    DICT.forEach(function (d) {
      var m = low.match(d[0]);
      if (m) { add(d[2], typeof d[1] === "function" ? d[1](m) : d[1]); low = low.replace(d[0], " "); }
    });
    var piece = c.piece[0] || "engagement ring";
    var stone = c.carat.concat(c.shape, c.stone).join(" ");
    var pair = /^pair of /.test(piece);
    var subject = (pair ? "pair of " : "") + [c.style.join(" "), c.metal[0] || "", piece.replace(/^pair of /, "")].filter(Boolean).join(" ")
      + (stone ? " with " + (/^[aeiou]/.test(stone) ? "an " : "a ") + stone : "")
      + (c.setting.length ? " in " + c.setting.join(" and ") : "")
      + (c.other.length ? ", " + c.other.join(", ") : "");
    var place = /earring/.test(piece) ? "displayed in an open ivory jewelry box" : "on white marble surface";
    var out = "close-up product shot of " + (/^[aeiou]/i.test(subject) ? "an " : "a ") + subject + ", " + place + ", " + STYLE_SUFFIX;
    if (user) out += ". " + user.slice(0, 300);
    return out;
  }
  window.__buildPrompt = buildPrompt;
  function describe() {
    var sel = selectsSpanish();
    var p = state.prompt || "";
    return (p ? p : "Sin descripción") + (sel.length ? " (" + sel.join(", ") + ")" : "");
  }

  // ---- Generación con Pollinations (gratis, sin clave)
  var loading = $("#loading"), empty = $("#empty"), result = $("#result"), img = $("#resultImg"), cap = $("#resultCap");
  var loadTitle = $("#loadTitle"), loadMsg = $("#loadMsg"), prog = $("#progBar"), quoteRow = $("#quoteRow");
  var tick = null;

  function show(which) {
    empty.hidden = which !== "empty";
    loading.hidden = which !== "loading";
    result.hidden = which !== "result";
  }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  function fetchWithTimeout(url, ms) {
    var ctl = new AbortController();
    var t = setTimeout(function () { ctl.abort(); }, ms);
    return fetch(url, { signal: ctl.signal, mode: "cors" }).finally(function () { clearTimeout(t); });
  }

  async function generate() {
    if (state.busy) return;
    var user = promptEl.value.trim();
    if (!user && !selectsSpanish().length) {
      promptEl.focus();
      promptEl.placeholder = "Escribe una idea o elige al menos una opción abajo para generar tu diseño.";
      return;
    }
    state.busy = true;
    state.prompt = user;
    state.fallback = false;
    genBtn.disabled = true;
    genBtn.querySelector("span").textContent = "Generando…";
    setTools(false);
    quoteRow.hidden = true;
    show("loading");
    loadTitle.textContent = "Creando tu diseño…";
    loadMsg.textContent = "Suele tardar entre 5 y 20 segundos.";
    var start = Date.now();
    clearInterval(tick);
    tick = setInterval(function () {
      var s = (Date.now() - start) / 1000;
      prog.style.width = Math.min(92, (s / 20) * 85) + "%";
    }, 300);
    var full = buildPrompt(user);
    var w = window.innerWidth < 600 ? 768 : 1024;
    var ok = false;
    for (var attempt = 1; attempt <= MAX_ATTEMPTS && !ok; attempt++) {
      var seed = Math.floor(Math.random() * 1e9);
      var url = "https://image.pollinations.ai/prompt/" + encodeURIComponent(full) + "?width=" + w + "&height=" + w + "&nologo=true&seed=" + seed;
      var left = TOTAL_DEADLINE - (Date.now() - start);
      if (left < 5000) break;
      try {
        var res = await fetchWithTimeout(url, Math.min(ATTEMPT_TIMEOUT, left));
        var type = res.headers.get("content-type") || "";
        if (res.ok && type.indexOf("image") === 0) {
          var blob = await res.blob();
          if (state.blobUrl) URL.revokeObjectURL(state.blobUrl);
          state.blobUrl = URL.createObjectURL(blob);
          state.imageUrl = url;
          state.lastStatus = res.status;
          ok = true;
          break;
        }
        state.lastStatus = res.status;
        var wait = (parseInt(res.headers.get("retry-after"), 10) || 10) * 1000;
        if (attempt < MAX_ATTEMPTS) await countdown(wait, "El servicio gratuito de IA está ocupado.");
      } catch (err) {
        state.lastStatus = err && err.name === "AbortError" ? "timeout" : "network";
        if (attempt < MAX_ATTEMPTS && TOTAL_DEADLINE - (Date.now() - start) > 8000) await countdown(4000, state.lastStatus === "timeout" ? "Está tardando más de lo normal." : "No pudimos conectar con el servicio.");
      }
    }
    clearInterval(tick);
    prog.style.width = "100%";
    if (ok) {
      img.src = state.blobUrl;
      img.alt = "Diseño generado con IA: " + (user || selectsSpanish().join(", "));
      cap.textContent = "Imagen generada con IA a partir de tu idea. Es solo de inspiración: nuestro joyero ajusta proporciones y detalles para fabricarla.";
      $("#dlBtn").disabled = false;
    } else {
      state.fallback = true;
      state.imageUrl = "";
      img.src = "img/fallback.jpg";
      img.alt = "Anillo solitario de Littium (imagen de respaldo)";
      cap.innerHTML = "No pudimos generar la imagen en este momento porque el servicio gratuito de IA está saturado. Te mostramos un anillo de Littium como referencia: vuelve a intentarlo en un minuto o arma tu anillo en el <a href=\"https://josekb-arch.github.io/disenador-anillos/\">diseñador 3D</a>.";
      $("#dlBtn").disabled = true;
    }
    show("result");
    $("#copyBtn").disabled = false;
    $("#attachBtn").disabled = false;
    updateQuoteLinks();
    quoteRow.hidden = false;
    genBtn.disabled = false;
    genBtn.querySelector("span").textContent = "Generar diseño";
    state.busy = false;
    state.done = (state.done || 0) + 1;
  }

  async function countdown(ms, why) {
    var end = Date.now() + ms;
    loadTitle.textContent = "Un momento…";
    while (Date.now() < end) {
      loadMsg.textContent = why + " Reintentamos en " + Math.ceil((end - Date.now()) / 1000) + " s.";
      await sleep(250);
    }
    loadTitle.textContent = "Creando tu diseño…";
    loadMsg.textContent = "Reintentando…";
  }

  function setTools(on) { ["#copyBtn", "#attachBtn", "#dlBtn"].forEach(function (s) { $(s).disabled = !on; }); }

  $("#genForm").addEventListener("submit", function (e) { e.preventDefault(); generate(); });
  promptEl.addEventListener("keydown", function (e) { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) generate(); });

  // ---- Cotizar / herramientas
  function quoteText() {
    var lines = ["Hola Littium, me gustaría cotizar este diseño:", "", "Idea: " + describe()];
    if (state.imageUrl) lines.push("", "Imagen de referencia (IA): " + state.imageUrl);
    lines.push("", "Lo hice en el diseñador con IA: " + location.href.split("#")[0]);
    return lines.join("\n");
  }
  function waHref(text) { return "https://wa.me/" + WHATSAPP_NUMBER + "?text=" + encodeURIComponent(text); }
  function mailHref(subject, text) { return "mailto:" + EMAIL + "?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(text); }
  function updateQuoteLinks() {
    var t = quoteText();
    $("#waBtn").href = waHref(t);
    $("#mailBtn").href = mailHref("Cotización de diseño con IA", t);
  }

  $("#copyBtn").addEventListener("click", function () {
    var t = describe();
    var btn = $("#copyBtn span");
    (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () {
      btn.textContent = "¡Copiado!";
    }).catch(function () { btn.textContent = "No se pudo copiar"; }).finally(function () {
      setTimeout(function () { btn.textContent = "Copiar descripción"; }, 1800);
    });
  });
  $("#dlBtn").addEventListener("click", function () {
    if (!state.blobUrl) return;
    var a = document.createElement("a");
    a.href = state.blobUrl;
    a.download = "littium-diseno-ia.jpg";
    document.body.appendChild(a);
    a.click();
    a.remove();
  });
  function attach() {
    if (!state.done) { document.getElementById("disenador-ia").scrollIntoView({ behavior: "smooth" }); promptEl.focus({ preventScroll: true }); return; }
    var notes = $("#fNotes");
    var add = "Diseño de IA: " + describe() + (state.imageUrl ? "\nImagen: " + state.imageUrl : "");
    if (notes.value.indexOf(add) < 0) notes.value = (notes.value ? notes.value + "\n\n" : "") + add;
    $("#notesCount").textContent = notes.value.length.toLocaleString("es-MX") + " / 5,000";
    var th = $("#attachThumb");
    th.src = img.src;
    th.hidden = false;
    $("#attachNote").textContent = state.fallback ? "Adjuntamos tu descripción (la imagen no se pudo generar)." : "Diseño adjunto. Su descripción y el enlace a la imagen se agregaron a tus notas.";
    document.getElementById("contacto").scrollIntoView({ behavior: "smooth" });
  }
  $("#attachBtn").addEventListener("click", attach);
  $("#attachBtn2").addEventListener("click", attach);
  $("#fNotes").addEventListener("input", function (e) { $("#notesCount").textContent = e.target.value.length.toLocaleString("es-MX") + " / 5,000"; });

  // ---- Formulario de contacto -> correo o WhatsApp (sin servidor)
  function leadText() {
    var v = function (id) { return $(id).value.trim(); };
    return [
      "Hola Littium, quiero crear una joya a medida.",
      "",
      "Nombre: " + v("#fName") + " " + v("#fLast"),
      "Teléfono: " + (v("#fPhone") || "—"),
      "Correo: " + (v("#fEmail") || "—"),
      "Tipo de joya: " + (v("#fType") || "—"),
      "Talla: " + (v("#fSize") || "—"),
      "Fecha ideal: " + (v("#fDate") || "—"),
      "Presupuesto: " + (v("#fBudget") || "—"),
      "Código promocional: " + (v("#fPromo") || "—"),
      "",
      "Notas de diseño:",
      v("#fNotes")
    ].join("\n");
  }
  function validLead() {
    var err = $("#formError");
    var miss = [];
    if (!$("#fName").value.trim()) miss.push("nombre");
    if (!$("#fLast").value.trim()) miss.push("apellido");
    if (!$("#fPhone").value.trim() && !$("#fEmail").value.trim()) miss.push("teléfono o correo");
    if (!$("#fType").value) miss.push("tipo de joya");
    if (!$("#fNotes").value.trim()) miss.push("notas de diseño");
    err.hidden = !miss.length;
    err.textContent = miss.length ? "Falta: " + miss.join(", ") + "." : "";
    return !miss.length;
  }
  $("#leadForm").addEventListener("submit", function (e) {
    e.preventDefault();
    if (!validLead()) return;
    window.location.href = mailHref("Nueva solicitud de joya a medida", leadText());
  });
  $("#waLead").addEventListener("click", function () {
    if (!validLead()) return;
    window.open(waHref(leadText()), "_blank", "noopener");
  });
})();
