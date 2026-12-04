import { CONFIG } from './config.js';
import {
    focusPhoto, getAlbumPhotos, getPhotoPage, isMemorialPhoto,
    movePhoto, removePhoto, selectMemorialPhoto,
} from './photos.js';

const dialog = document.getElementById('album-dialog');
const list = document.getElementById('album-photos');
const title = document.getElementById('album-title');
const status = document.getElementById('album-status');
const hint = document.getElementById('album-hint');
const giftTools = document.getElementById('album-gift-tools');
const nextGift = document.getElementById('album-next-gift');
const close = document.getElementById('album-close');
let giftPage = null;
let focusChanged;

export function initAlbum(onFocusChanged) {
    focusChanged = onFocusChanged;
    close.addEventListener('click', () => dialog.close());
    document.getElementById('album-btn').addEventListener('click', () => openAlbum());
    document.getElementById('album-show-all').addEventListener('click', () => {
        openAlbum();
        close.focus();
    });
    nextGift.addEventListener('click', () => openAlbum(giftPage + 1));
    document.addEventListener('photoschange', () => {
        if (dialog.open) renderAlbum();
    });
}

export function openAlbum(group = null) {
    giftPage = group === null ? null : group % getPhotoPage().pages;
    renderAlbum();
    if (!dialog.open) dialog.showModal();
}

function updateStatus() {
    const entries = getAlbumPhotos();
    const { maxCount, posterCount } = CONFIG.photos;
    const selected = entries.filter(isMemorialPhoto).length;
    status.textContent = entries.length
        ? `已导入 ${entries.length} / ${maxCount} 张 · 纪念作品已选 ${selected} / ${posterCount} 张`
        : `已导入 0 / ${maxCount} 张。上传照片或导入文件夹，就能把回忆挂上树。`;
}

function renderAlbum() {
    const entries = getAlbumPhotos();
    const { pages, visible } = getPhotoPage();
    if (giftPage !== null) giftPage = Math.min(giftPage, pages - 1);
    const start = giftPage === null ? 0 : giftPage * visible;
    const shown = giftPage === null ? entries : entries.slice(start, start + visible);
    const active = document.activeElement;
    const previousEntry = active?.closest('li')?.albumEntry;
    const action = active?.dataset.albumAction;

    title.textContent = giftPage === null ? '回忆相册' : `礼盒回忆 · 第 ${giftPage + 1} / ${pages} 组`;
    hint.hidden = !entries.length;
    giftTools.hidden = giftPage === null;
    nextGift.disabled = pages < 2;
    updateStatus();
    list.replaceChildren(...shown.map((entry, index) => buildCard(entry, start + index, entries.length)));

    if (previousEntry && action) {
        const row = [...list.children].find((item) => item.albumEntry === previousEntry);
        const control = row?.querySelector(`[data-album-action="${action}"]`);
        (control && !control.disabled ? control : row?.querySelector('button') || close).focus();
    }
}

function button(label, action, name, handler) {
    const element = document.createElement('button');
    element.type = 'button';
    element.textContent = label;
    element.dataset.albumAction = action;
    element.setAttribute('aria-label', `${label}：${name}`);
    element.addEventListener('click', handler);
    return element;
}

function buildCard(entry, index, count) {
    const row = document.createElement('li');
    row.albumEntry = entry;
    const preview = button('放大', 'preview', entry.name, () => {
        dialog.close();
        if (focusPhoto(entry)) focusChanged();
    });
    preview.className = 'album-preview';
    preview.replaceChildren(entry.thumb);

    const name = document.createElement('p');
    name.className = 'album-name';
    name.textContent = entry.name;
    name.title = entry.name;

    const tools = document.createElement('div');
    tools.className = 'album-photo-actions';
    const up = button('上移', 'up', entry.name, () => movePhoto(entry, -1));
    const down = button('下移', 'down', entry.name, () => movePhoto(entry, 1));
    up.disabled = index === 0;
    down.disabled = index === count - 1;
    const first = button('移到最前', 'first', entry.name, () => movePhoto(entry, -index));
    first.disabled = index === 0;
    const remove = button('移除', 'remove', entry.name, () => removePhoto(entry));
    tools.append(up, down, first, remove);

    const label = document.createElement('label');
    label.className = 'album-selection';
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.dataset.albumAction = 'memorial';
    checkbox.checked = isMemorialPhoto(entry);
    checkbox.setAttribute('aria-label', `选入纪念作品：${entry.name}`);
    checkbox.addEventListener('change', () => {
        if (selectMemorialPhoto(entry, checkbox.checked)) {
            updateStatus();
        } else {
            checkbox.checked = false;
            status.textContent = `纪念作品已选满 ${CONFIG.photos.posterCount} 张。取消一张后可继续选择。`;
        }
    });
    label.append(checkbox, '选入纪念作品');
    row.append(preview, name, tools, label);
    return row;
}
