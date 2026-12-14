// Recordatorios insistentes: mientras haya hábitos pendientes hoy y la app siga activa.
(() => {
    const CLAVE = 'habitus_v6_recordatorio_min';
    const minutos = () => Number(localStorage.getItem(CLAVE)) || 5;
    const hoy = () => obtenerFechaLocalStr(obtenerFechaLocal());
    let ultimoEnvio = 0, ultimoCuerpo = '', dia = '', ocupado = false, avisoStock = '';

    // Las alertas con hora usan su propia etiqueta para que el recordatorio fijo no las bloquee.
    const original = triggerNotificacion;
    triggerNotificacion = (titulo, cuerpo, op) =>
        original(titulo, cuerpo, op || { tag: 'habitus-alerta', permitirReemplazo: true });

    async function revisar(forzar) {
        if (ocupado || !('serviceWorker' in navigator) || window.Notification?.permission !== 'granted') return;
        ocupado = true;
        try {
            const reg = await navigator.serviceWorker.ready;
            const pendientes = (estructuraFechas[hoy()] || []).filter(t => !t.completada && !t.omitida);
            const activas = await reg.getNotifications({ tag: 'habitus-widget' });
            if (!pendientes.length) { activas.forEach(n => n.close()); ultimoCuerpo = ''; return; }
            const cuerpo = `Faltan ${pendientes.length}: ` + pendientes.map(t => t.texto + (t.hora ? ` (${t.hora})` : '')).join(', ');
            const vencido = Date.now() - ultimoEnvio >= minutos() * 60000;
            // Se envía si cambió la lista o si la borraron y ya pasó el intervalo.
            if (forzar !== true && cuerpo === ultimoCuerpo && (activas.length || !vencido)) return;
            await reg.showNotification('Hábitos pendientes', { body: cuerpo, tag: 'habitus-widget', renotify: true, requireInteraction: true });
            ultimoEnvio = Date.now(); ultimoCuerpo = cuerpo;
        } finally { ocupado = false; }
    }

    async function ciclo() {
        if (dia !== hoy()) { dia = hoy(); prepararTareasRecurrentes(dia); }
        await evaluarAlertasProgramadas(obtenerFechaLocal());
        await revisar();
        const faltan = window.Inventario?.stockBajo() || [];
        if (faltan.length && avisoStock !== hoy() && await original('Stock bajo', faltan.join(', '), { tag: 'habitus-stock', permitirReemplazo: true })) avisoStock = hoy();
    }
    sincronizarNotificacionWidget = () => revisar();

    $('view-personal').insertAdjacentHTML('beforeend', `
      <div class="bg-[#09090b] p-4 rounded-xl border border-[#18181b] space-y-2 text-xs text-[#a1a1aa]">
        <label class="block">Si borro el recordatorio, reenviarlo a los (minutos)
          <input id="rec-min" type="number" min="1" value="${minutos()}" class="w-full bg-[#121214] border border-[#27272a] rounded-md p-2 text-sm text-white"></label>
        <button id="rec-activar" class="bg-white text-black font-bold px-3 py-2 rounded-md">Activar notificaciones</button>
      </div>`);
    $('rec-min').onchange = ev => localStorage.setItem(CLAVE, Math.max(1, Number(ev.target.value) || 5));
    $('rec-activar').onclick = async () => {
        const permiso = await window.Notification?.requestPermission();
        if (permiso !== 'granted') return alert('Activa las notificaciones de Habitus en los ajustes del navegador.');
        revisar(true);
    };
    function $(id) { return document.getElementById(id); }
    setInterval(ciclo, 30000);
    document.addEventListener('visibilitychange', ciclo);
    ciclo();
})();
