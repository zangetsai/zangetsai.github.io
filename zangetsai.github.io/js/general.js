/* ZanCode — настройки: общие (рабочая папка, промпт, генерация, интерфейс, окно, о приложении) */
(function () {
  'use strict';
  const Z = window.Zan;
  const esc = Z.esc;

  Z.renderGeneral = function (body) {
    const s = Z.settings();
    const info = Z.info || {};
    const ws = s.workspace || '';
    const temp = (s.temperature === null || s.temperature === undefined) ? '' : s.temperature;
    const blur = Number.isFinite(Number(s.glassBlur)) ? Number(s.glassBlur) : 22;

    let html = '';
    html += '<h3 class="sec-title">Общие</h3>';
    html += '<p class="sec-desc">Рабочая папка, поведение агента, параметры генерации и оформление. Основные настройки применяются сразу.</p>';

    // Рабочая папка
    html += '<h4 class="sec-sub">Рабочая папка (проект)</h4>';
    html += '<div class="kv" style="margin-bottom:8px"><div class="kv-row"><span class="k">Папка</span><span class="v">' + esc(ws || 'не выбрана — агент не сможет читать и изменять файлы') + '</span>' +
      '<button class="btn xs" id="genPickWs">Выбрать папку</button>' +
      (ws ? '<button class="btn xs ghost" id="genOpenWs" title="Открыть в проводнике">' + Z.icon('folder') + '</button>' : '') +
      (ws ? '<button class="btn xs ghost" id="genClearWs" title="Сбросить">' + Z.icon('x') + '</button>' : '') + '</div></div>';
    html += '<div class="help-box info"><span class="ico">' + Z.icon('shield') + '</span><div><b>Песочница:</b> встроенные инструменты (<code>list_dir</code>, <code>read_file</code>, <code>search_files</code>, <code>write_file</code>, <code>edit_file</code>, <code>delete_path</code>, <code>run_command</code>) работают только внутри выбранной рабочей папки. Абсолютные пути вне неё и выход через <code>..</code> запрещены.</div></div>';

    // Системный промпт
    html += '<h4 class="sec-sub">Системный промпт</h4>';
    html += '<div class="field"><label>Дополнительные инструкции для модели <em>добавляются к базовому промпту ZanCode</em></label>' +
      '<textarea id="genPrompt" rows="4" placeholder="Например: отвечай кратко, используй TypeScript и функциональный стиль, комментируй код на русском…">' + esc(s.systemPrompt || '') + '</textarea></div>';
    html += '<div class="row-actions" style="margin:10px 0 0"><button class="btn sm primary" id="genSavePrompt">' + Z.icon('check') + ' Сохранить промпт</button><span class="card-sub">Длина: ' + (s.systemPrompt || '').length + ' симв.</span></div>';

    // Генерация
    html += '<h4 class="sec-sub">Параметры генерации</h4>';
    html += '<div class="form-grid">';
    html += '<div class="field"><label>Temperature <em>0–2; пусто — по умолчанию</em></label><input type="number" id="genTemp" min="0" max="2" step="0.05" value="' + esc(temp) + '" placeholder="по умолчанию"></div>';
    html += '<div class="field"><label>Максимум токенов ответа</label><input type="number" id="genMaxTok" min="256" max="200000" step="256" value="' + esc(s.maxTokens == null ? 8192 : s.maxTokens) + '" placeholder="8192"></div>';
    html += '</div><div class="row-actions" style="margin:10px 0 0"><button class="btn sm primary" id="genSaveGen">' + Z.icon('check') + ' Применить параметры</button><span class="card-sub">Лимит шагов агента за один запрос — 30.</span></div>';

    // Режимы
    html += '<h4 class="sec-sub">Режимы и подтверждения</h4>';
    html += '<div class="card"><div class="card-head"><div class="card-ico gold">' + Z.icon('shield') + '</div><div class="card-main">' +
      '<div class="card-title">Автоматически разрешать инструменты</div>' +
      '<p class="card-desc">Если включено, изменяющие действия (запись, редактирование и удаление файлов, команды PowerShell, инструменты плагинов и MCP) выполняются без карточки подтверждения. Включайте только в доверенной рабочей папке.</p>' +
      '</div><div class="card-actions"><label class="switch"><input type="checkbox" id="genAuto"' + (s.autoApprove ? ' checked' : '') + '><span class="track"></span></label></div></div></div>';
    html += '<div class="help-box info"><span class="ico">' + Z.icon('info') + '</span><div><b>Режимы в верхней панели:</b> <b>Агент</b> — все инструменты; <b>План</b> — только чтение и поиск, без изменений (строит план); <b>Чат</b> — без инструментов, только ответы. Режим можно менять для каждого сообщения.</div></div>';

    // Оформление
    html += '<h4 class="sec-sub">Оформление</h4>';
    html += '<div class="card"><div class="card-head"><div class="card-ico">' + Z.icon('sparkles') + '</div><div class="card-main">' +
      '<div class="card-title">Фоновая сцена zangetsai.github.io <span class="chip ' + (s.showOrb !== false ? 'ok' : 'muted') + '"><i></i>' + (s.showOrb !== false ? 'показана' : 'скрыта') + '</span></div>' +
      '<p class="card-desc">Орб с логотипом, кольцами, чипами и код-карточкой за матовым стеклом интерфейса. Наведите курсор на орб — логотип слегка наклонится за указателем.</p>' +
      '</div><div class="card-actions"><label class="switch"><input type="checkbox" id="genOrb"' + (s.showOrb !== false ? ' checked' : '') + '><span class="track"></span></label></div></div>' +
      '<div class="card-foot"><span class="card-sub" style="font-family:var(--font-sans)">Размытие стекла: <b id="genBlurVal">' + blur + ' px</b></span>' +
      '<input type="range" id="genBlur" min="4" max="40" step="1" value="' + blur + '" style="flex:1;accent-color:var(--green);max-width:260px">' +
      '<span class="card-sub">Сильнее размытие — меньше виден фон</span></div></div>';

    // Окно
    html += '<h4 class="sec-sub">Окно</h4>';
    html += '<div class="row-actions"><button class="btn" id="genWinToggle">' + Z.icon('maximize') + ' Оконный / полноэкранный режим</button>' +
      '<button class="btn ghost" id="genWinMin">' + Z.icon('minimize') + ' Свернуть</button>' +
      '<button class="btn danger" id="genQuit">' + Z.icon('close') + ' Выход</button>' +
      '<span class="card-sub">Быстрый вызов окна и перетаскивание — за заголовок верхней панели (в оконном режиме)</span></div>';

    // О приложении
    html += '<h4 class="sec-sub">О приложении</h4>';
    html += '<div class="card"><div class="card-head"><div class="card-ico"><img src="img/logo.svg" alt="" style="width:22px;height:22px"></div><div class="card-main">' +
      '<div class="card-title">ZanCode <span class="chip ok">v' + esc(info.version || '3.0.0') + '</span><span class="chip muted">C++20 · Win32 · WebView2</span></div>' +
      '<p class="card-desc">Нативный настольный ИИ-клиент с агентскими инструментами, MCP, плагинами и передачей файлов. Дизайн и анимации вдохновлены главной страницей <a href="' + Z.SITE + '" data-site="' + Z.SITE + '">zangetsai.github.io</a>.</p>' +
      '</div></div><div class="card-foot"><button class="btn sm" id="genOpenSite">' + Z.icon('globe') + ' Открыть zangetsai.github.io</button>' +
      '<button class="btn sm ghost" id="genOpenData">' + Z.icon('folder') + ' Папка данных</button>' +
      '<button class="btn sm ghost" id="genOpenLog">' + Z.icon('fileText') + ' Журнал app.log</button></div>';
    html += '<div class="kv" style="margin-top:10px">' +
      '<div class="kv-row"><span class="k">Данные</span><span class="v">' + esc(info.dataDir || '') + '</span></div>' +
      '<div class="kv-row"><span class="k">Секреты</span><span class="v">' + esc((info.dataDir || '') + '\\secrets.json') + ' — ключи API (DPAPI)</span></div>' +
      '<div class="kv-row"><span class="k">Настройки</span><span class="v">' + esc(info.statePath || '') + '</span></div>' +
      '<div class="kv-row"><span class="k">Плагины</span><span class="v">' + esc(info.pluginsDir || '') + '</span></div>' +
      '<div class="kv-row"><span class="k">Журнал</span><span class="v">' + esc(info.logPath || '') + '</span></div>' +
      '</div></div>';

    body.innerHTML = html;
    const $ = (id) => body.querySelector('#' + id);
    body.querySelectorAll('[data-site]').forEach((a) => { a.onclick = (e) => { e.preventDefault(); Z.openSite(a.dataset.site); }; });

    // рабочая папка
    if ($('genPickWs')) $('genPickWs').onclick = async () => {
      try {
        const res = await Z.api('fs.pickFolder', { title: 'Выберите рабочую папку (корень проекта)' });
        if (res && res.path) { await Z.saveSettings({ workspace: res.path }); Z.toast('Рабочая папка: ' + res.path, 'ok'); }
      } catch (e) { Z.toast(e.message, 'err'); }
    };
    if ($('genOpenWs')) $('genOpenWs').onclick = () => Z.api('app.openPath', { path: ws }).catch((e) => Z.toast(e.message, 'err'));
    if ($('genClearWs')) $('genClearWs').onclick = async () => {
      try { await Z.saveSettings({ workspace: '' }); Z.toast('Рабочая папка сброшена', 'ok'); } catch (e) { Z.toast(e.message, 'err'); }
    };

    // промпт
    if ($('genSavePrompt')) $('genSavePrompt').onclick = async () => {
      const val = $('genPrompt').value;
      try { await Z.saveSettings({ systemPrompt: val }); Z.toast('Системный промпт сохранён', 'ok'); } catch (e) { Z.toast(e.message, 'err'); }
    };

    // генерация
    if ($('genSaveGen')) $('genSaveGen').onclick = async () => {
      const tRaw = $('genTemp').value.trim();
      const mRaw = $('genMaxTok').value.trim();
      let temperature = null;
      if (tRaw !== '') {
        const t = Number(tRaw);
        if (!Number.isFinite(t) || t < 0 || t > 2) { Z.toast('Temperature должна быть числом от 0 до 2', 'warn'); return; }
        temperature = Math.round(t * 100) / 100;
      }
      let maxTokens = 8192;
      if (mRaw !== '') {
        const m = Math.round(Number(mRaw));
        if (!Number.isFinite(m) || m < 256 || m > 200000) { Z.toast('Максимум токенов — от 256 до 200000', 'warn'); return; }
        maxTokens = m;
      }
      try { await Z.saveSettings({ temperature, maxTokens }); Z.toast('Параметры генерации сохранены', 'ok'); } catch (e) { Z.toast(e.message, 'err'); }
    };

    // автоподтверждение
    if ($('genAuto')) $('genAuto').onchange = async (e) => {
      const on = e.target.checked;
      if (on) {
        const ok = await Z.confirm('Включить авто-подтверждение?', 'Агент сможет без спроса записывать и удалять файлы в рабочей папке, выполнять команды PowerShell и вызывать инструменты плагинов/MCP. Продолжить?', 'Включить', true);
        if (!ok) { e.target.checked = false; return; }
      }
      try { await Z.saveSettings({ autoApprove: on }); Z.toast(on ? 'Авто-подтверждение включено' : 'Авто-подтверждение выключено', on ? 'warn' : 'ok'); } catch (err) { Z.toast(err.message, 'err'); }
    };

    // оформление
    if ($('genOrb')) $('genOrb').onchange = async (e) => {
      try { await Z.saveSettings({ showOrb: e.target.checked }); } catch (err) { Z.toast(err.message, 'err'); }
    };
    if ($('genBlur')) {
      let saveTimer = 0;
      $('genBlur').oninput = (e) => {
        const v = Number(e.target.value);
        document.documentElement.style.setProperty('--glass-blur', v + 'px');
        if ($('genBlurVal')) $('genBlurVal').textContent = v + ' px';
        clearTimeout(saveTimer);
        saveTimer = setTimeout(() => { Z.saveSettings({ glassBlur: v }).catch(() => {}); }, 350);
      };
    }

    // окно
    if ($('genWinToggle')) $('genWinToggle').onclick = () => Z.api('app.window', { action: 'toggle' }).catch((e) => Z.toast(e.message, 'err'));
    if ($('genWinMin')) $('genWinMin').onclick = () => Z.api('app.window', { action: 'minimize' }).catch((e) => Z.toast(e.message, 'err'));
    if ($('genQuit')) $('genQuit').onclick = async () => {
      const ok = await Z.confirm('Закрыть ZanCode?', 'Активные ответы моделей будут остановлены, история и настройки сохранены.', 'Выйти', true);
      if (ok) Z.api('app.quit', {}).catch(() => {});
    };

    // о приложении
    if ($('genOpenSite')) $('genOpenSite').onclick = () => Z.openSite(Z.SITE);
    if ($('genOpenData')) $('genOpenData').onclick = () => Z.api('app.openPath', { path: info.dataDir || '' }).catch((e) => Z.toast(e.message, 'err'));
    if ($('genOpenLog')) $('genOpenLog').onclick = () => Z.api('app.openLog', {}).catch((e) => Z.toast(e.message, 'err'));
  };
})();
