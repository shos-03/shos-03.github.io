import { applyTextTypography } from './typography.js';

const MAX_VISIBLE_NEWS = 5;
const STATUS_FILLS = new Map([
    ['in preparation', '25%'],
    ['submitted', '50%'],
    ['under review', '50%'],
    ['accepted', '75%'],
    ['to be presented', '75%'],
    ['in press', '75%'],
]);

applyTextTypography(document.querySelector('main'));
initSection('news-items', initNews);
initSection('publications-list', initPublications);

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
