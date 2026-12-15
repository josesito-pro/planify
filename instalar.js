/* Planify · botón de instalación de la página pública */
(function () {
  var btn = document.getElementById('btnInstalar');
  var ya = document.getElementById('yaInst');
  var evt = null;
  var ua = navigator.userAgent || '';
  var esIOS = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var instalada = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

  function mostrarYa() {
    btn.classList.add('hide');
    ya.style.display = 'block';
  }
  if (instalada) mostrarYa();

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    evt = e;
  });
  window.addEventListener('appinstalled', mostrarYa);

  btn.addEventListener('click', function () {
    if (evt) {
      evt.prompt();
      evt.userChoice.then(function () { evt = null; });
      return;
    }
    /* sin aviso automático (iPhone, o el navegador no lo ofrece): llevar a las instrucciones */
    var g = document.getElementById(esIOS ? 'guiaIphone' : 'guiaAndroid');
    document.getElementById('instalar').scrollIntoView({ behavior: 'smooth' });
    if (g) {
      g.style.outline = '4px solid #f2a90e';
      setTimeout(function () { g.style.outline = ''; }, 3500);
    }
  });
})();
