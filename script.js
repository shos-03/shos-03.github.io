document.addEventListener('DOMContentLoaded', () => {
    applyTextTypography(document.querySelector('main'));
    loadSection('news-items', initNewsToggle);
    loadSection('publications-list', initPublications);
});

async function loadSection(id, initialize) {
    const target = document.getElementById(id);
    if (!target) return;

    const url = target.dataset.source;

    try {
        const response = await fetch(url, { cache: 'no-store' });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);

        target.innerHTML = await response.text();
        initialize(target);
        applyTextTypography(target);
    } catch (error) {
        console.warn(`Failed to load ${url}:`, error);
    }
}

function initNewsToggle(list) {
    const button = document.getElementById('news-toggle');
    const extraItems = Array.from(list.querySelectorAll('.news-grid')).slice(2);
    if (!button || !extraItems.length) return;

    extraItems.forEach(item => { item.hidden = true; });
    button.hidden = false;

    button.addEventListener('click', () => {
        const showAll = button.getAttribute('aria-expanded') === 'false';
        button.setAttribute('aria-expanded', String(showAll));
        button.textContent = showAll ? 'SHOW LESS' : 'SHOW ALL';
        applyTextTypography(button);

        extraItems.forEach(item => { item.hidden = !showAll; });
    });
}

function initPublications(list) {
    const statusFills = new Map([
        ['in preparation', '25%'],
        ['submitted', '50%'],
        ['under review', '50%'],
        ['accepted', '75%'],
        ['to be presented', '75%'],
        ['in press', '75%'],
    ]);

    list.querySelectorAll('.publication-status').forEach(badge => {
        const status = badge.textContent.trim().toLowerCase();
        if (statusFills.has(status)) {
            badge.style.setProperty('--status-fill', statusFills.get(status));
        }
    });

    list.querySelectorAll('.publication-item').forEach(item => {
        const button = item.querySelector('.abstract-toggle');
        if (!button) return;

        const abstract = item.querySelector('.publication-abstract');
        if (!abstract?.textContent.trim()) {
            button.remove();
            return;
        }

        button.addEventListener('click', () => {
            const expanded = abstract.hidden;
            abstract.hidden = !expanded;
            button.setAttribute('aria-expanded', String(expanded));
            button.textContent = expanded ? 'HIDE ABS' : 'SHOW ABS';
            applyTextTypography(button);
        });
    });
}

function applyTextTypography(root) {
    if (!root) return;

    const textPattern = /，|[A-Za-z0-9]+(?:[A-Za-z0-9 .,/()&+:-]*[A-Za-z0-9])?/g;
    const textTest = /[，A-Za-z0-9]/;

    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
        acceptNode(node) {
            const parent = node.parentElement;
            if (!parent) return NodeFilter.FILTER_REJECT;
            if (parent.closest('script, style, code, pre, svg, textarea, .latin-text, .punctuation-comma')) {
                return NodeFilter.FILTER_REJECT;
            }
            if (!node.nodeValue || !textTest.test(node.nodeValue)) return NodeFilter.FILTER_REJECT;
            return NodeFilter.FILTER_ACCEPT;
        },
    });

    const nodes = [];
    while (walker.nextNode()) {
        nodes.push(walker.currentNode);
    }

    nodes.forEach(node => wrapTypographyText(node, textPattern));
    applyPunctuationFallback(root);
}

// Approximate contextual CJK spacing where the native CSS property is absent.
// Keep ordinary inline spans so the browser retains Japanese line breaking.
function applyPunctuationFallback(root) {
    if (window.CSS && CSS.supports('text-spacing-trim', 'trim-start')) return;

    const opening = '（［｛〈《「『【〔〖〘〚';
    const closing = '）］｝〉》」』】〕〗〙〛、。，．';
    const middle = '・：；';
    const changes = new Map();
    let flow = [];

    const flush = () => {
        flow.forEach(({ node, offset, char }, index) => {
            const previous = flow[index - 1]?.char;
            const next = flow[index + 1]?.char;
            let trim = '';
            if (opening.includes(char) && (!previous || (opening + closing + middle + '　').includes(previous))) {
                trim = 'punctuation-trim-start';
            } else if (closing.includes(char) && next && (closing + middle + '　').includes(next)) {
                trim = 'punctuation-trim-end';
            }
            const existing = node.parentElement.closest('.punctuation-trim');
            if (existing) {
                existing.classList.remove('punctuation-trim-start', 'punctuation-trim-end');
                if (trim) existing.classList.add(trim);
            } else if (trim) {
                if (!changes.has(node)) changes.set(node, []);
                changes.get(node).push({ offset, trim });
            }
        });
        flow = [];
    };

    const visit = node => {
        if (node.nodeType === Node.TEXT_NODE) {
            // Ignore indentation before the first visible character of a block.
            for (let offset = 0; offset < node.nodeValue.length; offset++) {
                const char = node.nodeValue[offset];
                if (!flow.length && /\s/.test(char)) continue;
                flow.push({ node, offset, char });
            }
            return;
        }
        if (node.nodeType !== Node.ELEMENT_NODE) return;
        if (node.matches('script, style, code, pre, svg, textarea, img, br, hr, input, select')) {
            flush();
            return;
        }
        const display = getComputedStyle(node).display;
        const boundary = node !== root && display !== 'inline' && display !== 'contents';
        if (boundary) flush();
        Array.from(node.childNodes).forEach(visit);
        if (boundary) flush();
    };

    visit(root);
    flush();
    changes.forEach((marks, node) => {
        const fragment = document.createDocumentFragment();
        const text = node.nodeValue;
        let start = 0;
        marks.forEach(({ offset, trim }) => {
            fragment.appendChild(document.createTextNode(text.slice(start, offset)));
            const span = document.createElement('span');
            span.className = `punctuation-trim ${trim}`;
            span.textContent = text[offset];
            fragment.appendChild(span);
            start = offset + 1;
        });
        fragment.appendChild(document.createTextNode(text.slice(start)));
        node.parentNode.replaceChild(fragment, node);
    });
}

function wrapTypographyText(node, pattern) {
    const text = node.nodeValue;
    if (!text) return;

    pattern.lastIndex = 0;
    const fragments = document.createDocumentFragment();
    let lastIndex = 0;
    let match = null;

    while ((match = pattern.exec(text)) !== null) {
        const matchText = match[0];
        const startIndex = match.index;
        const endIndex = startIndex + matchText.length;

        if (startIndex > lastIndex) {
            fragments.appendChild(document.createTextNode(text.slice(lastIndex, startIndex)));
        }

        const span = document.createElement('span');
        span.className = matchText === '，' ? 'punctuation-comma' : 'latin-text';
        span.textContent = matchText;
        fragments.appendChild(span);

        lastIndex = endIndex;
    }

    if (lastIndex < text.length) {
        fragments.appendChild(document.createTextNode(text.slice(lastIndex)));
    }

    node.parentNode.replaceChild(fragments, node);
}
