const TEXT_RUN = /，|[A-Za-z0-9]+(?:[A-Za-z0-9 .,/()&+:-]*[A-Za-z0-9])?/g;
const SKIP = 'script, style, code, pre, svg, textarea';
const OPENING = '（［｛〈《「『【〔〖〘〚';
const CLOSING = '）］｝〉》」』】〕〗〙〛、。，．';
const PUNCTUATION = OPENING + CLOSING + '・：；　';

export function applyTextTypography(root) {
    if (!root) return;

    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) {
        const node = walker.currentNode;
        if (node.parentElement.closest(`${SKIP}, .latin-text, .punctuation-comma`)) continue;
        if (/[，A-Za-z0-9]/.test(node.data)) nodes.push(node);
    }

    // Finish walking before replacing text nodes.
    for (const node of nodes) {
        const ranges = Array.from(node.data.matchAll(TEXT_RUN), match => ({
            start: match.index,
            length: match[0].length,
            className: match[0] === '，' ? 'punctuation-comma' : 'latin-text',
        }));
        wrapRanges(node, ranges);
    }

    if (!window.CSS?.supports('text-spacing-trim', 'trim-start')) {
        trimPunctuation(root);
    }
}

function wrapRanges(node, ranges) {
    const fragment = document.createDocumentFragment();
    let offset = 0;
    for (const { start, length, className } of ranges) {
        if (start > offset) fragment.append(node.data.slice(offset, start));

        const span = document.createElement('span');
        span.className = className;
        offset = start + length;
        span.textContent = node.data.slice(start, offset);
        fragment.append(span);
    }
    if (offset < node.length) fragment.append(node.data.slice(offset));
    node.replaceWith(fragment);
}

// Keep adjacent text across inline elements in the same punctuation context.
function visitText(node, visit, reset) {
    if (node.nodeType === Node.TEXT_NODE) {
        visit(node);
        return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    if (node.matches(`${SKIP}, img, br, hr, input, select`)) {
        reset();
        return;
    }

    const display = getComputedStyle(node).display;
    const boundary = display !== 'inline' && display !== 'contents';
    if (boundary) reset();
    for (const child of node.childNodes) visitText(child, visit, reset);
    if (boundary) reset();
}

// Fallback for browsers without text-spacing-trim. Only a closing mark
// needs to wait for the next character before we know which edge to trim.
function trimPunctuation(root) {
    const changes = new Map();
    let previous = null;

    function mark({ node, start }, edge) {
        if (node.parentElement.closest('.punctuation-trim')) return;
        if (!changes.has(node)) changes.set(node, []);
        changes.get(node).push({
            start,
            length: 1,
            className: `punctuation-trim punctuation-trim-${edge}`,
        });
    }

    function scan(node) {
        for (let start = 0; start < node.length; start++) {
            const char = node.data[start];
            if (!previous && /\s/.test(char)) continue;

            if (previous && CLOSING.includes(previous.char) && PUNCTUATION.includes(char)) {
                mark(previous, 'end');
            }
            if (OPENING.includes(char) && (!previous || PUNCTUATION.includes(previous.char))) {
                mark({ node, start }, 'start');
            }
            previous = { node, start, char };
        }
    }

    visitText(root, scan, () => { previous = null; });
    for (const [node, ranges] of changes) wrapRanges(node, ranges);
}
