type Stay = {
  id: string; name: string; type?: string; url?: string;
  suppliers?: Record<string, { link?: string; media?: { logoSquare?: string }; price?: { total?: number } }>;
  location?: { address?: string; distanceInMeters?: number };
  rating?: { value?: number; hotelStars?: number; count?: number };
  policies?: { instantBook?: boolean; freeCancellation?: boolean };
  media?: { thumbnail?: string };
};

type SearchResponse = { results?: Stay[]; meta?: { total?: number; hasMore?: boolean; currency?: string }; error?: string; message?: string };

const portal = document.querySelector<HTMLElement>('[data-stay-portal]');
const form = document.querySelector<HTMLFormElement>('[data-stay-search]');

if (portal && form) {
  const text = document.documentElement.lang === 'es'
    ? { loading: 'Buscando alojamientos…', failed: 'No se han podido cargar los alojamientos. Inténtalo de nuevo.', empty: 'No encontramos alojamientos con estos filtros.', found: 'alojamientos encontrados', cached: 'Resultados actualizados hace menos de un minuto', book: 'Ver disponibilidad', night: '/ noche', reviews: 'reseñas', from: 'Desde', more: 'Cargar más', total: 'total', cancellation: '✓ Cancelación gratis', instant: '⚡ Reserva inmediata', missing: 'Configura el proxy seguro de Stay22 para activar la búsqueda.' }
    : { loading: 'Searching stays…', failed: 'We could not load stays. Please try again.', empty: 'No stays match these filters.', found: 'stays found', cached: 'Results updated less than a minute ago', book: 'See availability', night: '/ night', reviews: 'reviews', from: 'From', more: 'Load more', total: 'total', cancellation: '✓ Free cancellation', instant: '⚡ Instant booking', missing: 'Set up the secure Stay22 proxy to enable search.' };
  const proxyUrl = portal.dataset.proxyUrl || '/api/stay22';
  const results = portal.querySelector<HTMLElement>('[data-results]')!;
  const status = portal.querySelector<HTMLElement>('[data-search-status]')!;
  const count = portal.querySelector<HTMLElement>('[data-result-count]')!;
  const subtitle = portal.querySelector<HTMLElement>('[data-result-subtitle]')!;
  const more = portal.querySelector<HTMLButtonElement>('[data-load-more]')!;
  const sort = portal.querySelector<HTMLSelectElement>('[data-sort]')!;
  const filterPanel = portal.querySelector<HTMLDetailsElement>('.filter-panel');
  const cache = new Map<string, { expires: number; data: SearchResponse }>();
  let response: SearchResponse = {};
  let page = 1;

  const selected = (name: string) => [...portal.querySelectorAll<HTMLInputElement>(`input[name="${name}"]:checked`)].map((item) => item.value);
  const price = (stay: Stay) => Object.values(stay.suppliers || {}).map((supplier) => supplier.price?.total).filter((value): value is number => typeof value === 'number').sort((a, b) => a - b)[0];
  const query = () => {
    const fields = new FormData(form);
    const params = new URLSearchParams({ address: String(fields.get('address') || ''), checkin: String(fields.get('checkin') || ''), checkout: String(fields.get('checkout') || ''), adults: String(fields.get('guests') || 2), rooms: '1', currency: 'EUR', pageSize: '12', page: String(page), lang: String(fields.get('lang') || 'en') });
    const types = selected('type'); const providers = selected('provider'); const rating = selected('rating')[0]; const stars = selected('stars');
    if (types.length) params.set('type', types.join(','));
    if (providers.length && providers.length < 4) params.set('provider', providers.join(','));
    if (rating && rating !== '0') params.set('minguestrating', rating);
    if (stars.length) params.set('minstarrating', String(Math.min(...stars.map(Number))));
    const min = portal.querySelector<HTMLInputElement>('[data-price-min]')!.value; const max = portal.querySelector<HTMLInputElement>('[data-price-max]')!.value;
    if (min !== '0') params.set('min', min); if (max !== '500') params.set('max', max);
    return params;
  };
  const filtered = () => response.results?.filter((stay) => (!portal.querySelector<HTMLInputElement>('input[name="freeCancellation"]')!.checked || stay.policies?.freeCancellation) && (!portal.querySelector<HTMLInputElement>('input[name="instantBook"]')!.checked || stay.policies?.instantBook)) || [];
  const render = () => {
    const stays = filtered();
    const ordered = [...stays].sort((a, b) => sort.value === 'price' ? (price(a) || Infinity) - (price(b) || Infinity) : sort.value === 'rating' ? (b.rating?.value || 0) - (a.rating?.value || 0) : 0);
    results.replaceChildren(...ordered.map(card));
    count.textContent = response.meta?.total ? `${response.meta.total.toLocaleString()} ${text.found}` : `${stays.length} ${text.found}`;
    more.hidden = !response.meta?.hasMore;
  };
  const card = (stay: Stay) => {
    const supplier = Object.entries(stay.suppliers || {}).find(([, item]) => item.price?.total !== undefined) || Object.entries(stay.suppliers || {})[0];
    const total = supplier?.[1].price?.total; const nights = Math.max(1, Math.round((new Date(String(new FormData(form).get('checkout'))).getTime() - new Date(String(new FormData(form).get('checkin'))).getTime()) / 86400000));
    const supplierName = supplier ? supplier[0] === 'hotelscom' ? 'Hotels.com' : supplier[0].replace(/^./, (letter) => letter.toUpperCase()) : '';
    const supplierLogo = supplier?.[1].media?.logoSquare;
    const article = document.createElement('article'); article.className = 'stay-card';
    const image = stay.media?.thumbnail ? `<img src="${escape(stay.media.thumbnail)}" alt="" loading="lazy">` : `<div class="stay-image-placeholder" aria-hidden="true">⌂</div>`;
    const stars = stay.rating?.hotelStars ? `<span class="stars">${'★'.repeat(stay.rating.hotelStars)}</span>` : '';
    const badges = [stay.policies?.freeCancellation ? `<span>${text.cancellation}</span>` : '', stay.policies?.instantBook ? `<span>${text.instant}</span>` : ''].join('');
    const provider = supplierName ? `<div class="provider">${supplierLogo ? `<img src="${escape(supplierLogo)}" alt="${escape(supplierName)}" loading="lazy">` : ''}<span>${escape(supplierName)}</span></div>` : '';
    article.innerHTML = `${image}<div class="stay-info"><div><h3>${escape(stay.name)}</h3>${stars}<p class="stay-address">${escape(stay.location?.address || '')}</p><div class="badges">${badges}</div></div><div class="stay-price">${stay.rating?.value ? `<p><b>${stay.rating.value.toFixed(1)}</b> ${stay.rating.count || 0} ${text.reviews}</p>` : ''}${total ? `<strong>${text.from} €${Math.round(total / nights)} <small>${text.night}</small></strong><span>€${Math.round(total)} ${text.total}</span>` : ''}${provider}<a href="${escape(supplier?.[1].link || stay.url || '#')}" target="_blank" rel="sponsored noopener">${text.book}</a></div></div>`;
    return article;
  };
  const escape = (value: string) => value.replace(/[&<>'"]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[character] || character));
  const search = async (append = false) => {
    const params = query(); const key = params.toString(); status.textContent = text.loading; more.disabled = true;
    try {
      const entry = cache.get(key); const data = entry && entry.expires > Date.now() ? entry.data : await fetch(`${proxyUrl}?${params}`, { headers: { Accept: 'application/json' } }).then(async (res) => { const payload = await res.json() as SearchResponse; if (!res.ok) throw new Error(payload.message || payload.error); cache.set(key, { data: payload, expires: Date.now() + 60_000 }); return payload; });
      response = append ? { ...data, results: [...(response.results || []), ...(data.results || [])] } : data; render(); status.textContent = entry ? text.cached : '';
      if (!data.results?.length && !append) status.textContent = text.empty;
    } catch (error) { status.textContent = error instanceof Error ? error.message : text.failed; }
    more.disabled = false;
  };
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    page = 1;
    portal.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    search();
  });
  portal.addEventListener('change', (event) => { if ((event.target as HTMLElement).matches('input, select')) { page = 1; search(); } });
  more.addEventListener('click', () => { page += 1; search(true); });
  portal.querySelector('[data-clear-filters]')?.addEventListener('click', () => { portal.querySelectorAll<HTMLInputElement>('input[type="checkbox"], input[type="radio"]').forEach((item) => { item.checked = item.name === 'type' || item.name === 'provider' || (item.name === 'rating' && item.value === '0'); }); page = 1; search(); });
  for (const input of portal.querySelectorAll<HTMLInputElement>('[data-price-min], [data-price-max]')) input.addEventListener('input', () => { portal.querySelector('[data-min-price]')!.textContent = `€${portal.querySelector<HTMLInputElement>('[data-price-min]')!.value}`; portal.querySelector('[data-max-price]')!.textContent = `€${portal.querySelector<HTMLInputElement>('[data-price-max]')!.value}+`; });
  if (filterPanel && !matchMedia('(min-width: 46rem)').matches) filterPanel.open = false;
  if (proxyUrl === '/api/stay22' && location.protocol === 'file:') status.textContent = text.missing;
  else search();
}
