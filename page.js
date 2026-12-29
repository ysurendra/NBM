{
  const S = window.SITE, $ = id => document.getElementById(id), note = $('note');

  // Contact and social links
  const digits = s => s.replace(/\D/g, '');
  const links = [
    ['WhatsApp', S.whatsapp, v => 'https://wa.me/' + digits(v)],
    ['Call', S.phone, v => 'tel:' + v.replace(/[^\d+]/g, '')],
    ['Instagram', S.instagram, v => v],
    ['Facebook', S.facebook, v => v]
  ];
  for (const [name, value, href] of links) {
    if (!value && !S.showEmpty) continue;
    const a = document.createElement('a');
    a.textContent = name;
    a.href = value ? href(value) : '#';
    if (!value) a.onclick = e => { e.preventDefault(); note.textContent = name + ' details have not been added yet.'; };
    else if (a.protocol === 'https:') { a.target = '_blank'; a.rel = 'noopener'; }
    $('links').append(a);
  }
}
