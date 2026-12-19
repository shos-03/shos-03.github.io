import { applyTextTypography } from './typography.js';

const MAX_VISIBLE_NEWS = 5;
// Web fonts can shift the bottom by a few pixels after anchor navigation.
const BOTTOM_TOLERANCE_PX = 4;
const STATUS_FILLS = new Map([
    ['in preparation', '25%'],
    ['submitted', '50%'],
    ['under review', '50%'],
    ['accepted', '75%'],
    ['to be presented', '75%'],
    ['in press', '75%'],
]);

applyTextTypography(document.querySelector('main'));
initNavigation();

const initialHash = location.hash;
Promise.all([
    initSection('news-items', initNews),
    initSection('publications-list', initPublications),
]).then(async () => {
    if (!initialHash) return;
    await document.fonts.ready;
    if (location.hash !== initialHash) return;
    document.getElementById(initialHash.slice(1))?.scrollIntoView({ behavior: 'instant' });
});

function initNavigation() {
    const root = document.documentElement;
    const items = Array.from(document.querySelectorAll('.page-nav a'), link => ({
        link,
        section: document.getElementById(link.hash.slice(1)),
    }));
    const home = items[0].link;
    let currentLink;

    function getActiveLink() {
        const offset = parseFloat(getComputedStyle(root).scrollPaddingTop);
        const atBottom = window.scrollY + root.clientHeight >= root.scrollHeight - BOTTOM_TOLERANCE_PX;

        // Several anchors can share the same scroll position near the end.
        const target = items.find(({ link }) => link.hash === location.hash);
        if (target) {
            const distance = target.section.getBoundingClientRect().top - offset;
            if (Math.abs(distance) <= 1 || (atBottom && distance > 0)) return target.link;
        }

        if (window.scrollY <= 0) return home;
        if (atBottom) return items.at(-1).link;

        // Track the last heading in the top quarter of the viewport, up to 200px.
        const threshold = Math.max(offset + 1, Math.min(200, root.clientHeight * 0.25));
        return items.findLast(({ section }) => section.getBoundingClientRect().top <= threshold)?.link ?? home;
    }

    function update() {
        const activeLink = getActiveLink();
        if (activeLink === currentLink) return;
        currentLink?.removeAttribute('aria-current');
        activeLink.setAttribute('aria-current', 'location');
        currentLink = activeLink;
    }

    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    window.addEventListener('hashchange', update);
    const observer = new ResizeObserver(update);
    items.forEach(({ section }) => observer.observe(section));
    update();
}

async function initSection(id, initialize) {
    const list = document.getElementById(id);
    if (!list) return;

    try {
        await loadSection(list);
    } catch (error) {
        console.warn(`Failed to load ${list.dataset.source}:`, error);
        return;
    }

    initialize(list);
    applyTextTypography(list);
}

async function loadSection(list) {
    const response = await fetch(list.dataset.source, { cache: 'no-store' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    list.innerHTML = await response.text();
}

function createToggle(targets, controlsId, collapsedLabel, expandedLabel = collapsedLabel) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'toggle-button';
    button.lang = 'en';
    button.setAttribute('aria-controls', controlsId);

    const label = document.createElement('span');
    label.className = 'latin-text';
    button.append(label);

    function setExpanded(expanded) {
        button.setAttribute('aria-expanded', String(expanded));
        label.textContent = expanded ? expandedLabel : collapsedLabel;
        targets.forEach(target => { target.hidden = !expanded; });
    }

    setExpanded(false);
    button.addEventListener('click', () => {
        setExpanded(button.getAttribute('aria-expanded') === 'false');
    });
    return button;
}

function initNews(list) {
    const items = Array.from(list.querySelectorAll(':scope > .news-item'));
    if (items.length < 2) return;

    const visibleCount = Math.min(MAX_VISIBLE_NEWS, items.length - 1);
    const extraItems = items.slice(visibleCount);
    const button = createToggle(extraItems, list.id, 'Show All', 'Show Less');
    button.id = 'news-toggle';
    document.querySelector('#news .section-header').append(button);
}

function initPublications(list) {
    list.querySelectorAll('.publication-status').forEach(setStatusFill);
    list.querySelectorAll('.publication-abstract').forEach(initAbstract);

    const items = Array.from(list.querySelectorAll(':scope > .publication-item'));
    numberPublications(items);
    const published = items.filter(item => !item.querySelector('.publication-status'));
    if (!published.length || published.length === items.length) return;

    const filter = document.getElementById('publications-filter');
    filter.checked = false;
    filter.closest('label').hidden = false;
    filter.addEventListener('change', () => {
        const visible = filter.checked ? published : items;
        numberPublications(visible);
        list.replaceChildren(...visible);
    });
}

// Safari can reuse stale list-item counters after filtering a reversed list.
function numberPublications(items) {
    items.forEach((item, index) => { item.value = items.length - index; });
}

function setStatusFill(badge) {
    const fill = STATUS_FILLS.get(badge.textContent.trim().toLowerCase());
    if (fill) badge.style.setProperty('--status-fill', fill);
}

function initAbstract(abstract, index) {
    const meta = abstract.closest('.publication-item')?.querySelector('.publication-meta');
    if (!meta || !abstract.textContent.trim()) return;

    abstract.id ||= `abstract-${index + 1}`;
    const button = createToggle([abstract], abstract.id, 'Abstract');
    button.classList.add('abstract-toggle');
    meta.append(button);
}
