import { createOrder, getOrderStatus, getUserInfo, initEntitlements, isSelfHosted, submitOrderProof, tierLabel } from './entitlements.js';

let currentOrder = null;
const statusEl = document.getElementById('shop-status');
const userEl = document.getElementById('shop-user');
const messageEl = document.getElementById('shop-message');

function render(entitlement) {
    if (isSelfHosted()) {
        statusEl.textContent = '自行部署版已完全开放，不需要购买或兑换。';
        userEl.textContent = '';
        document.querySelector('.shop-products')?.setAttribute('hidden', '');
        document.getElementById('payment-panel')?.setAttribute('hidden', '');
        return;
    }
    const photo = entitlement.tier === 'full' || entitlement.tier === 'bundle' ? '纪念照片不限次' : `纪念照片剩余 ${entitlement.photo_exports_left} 次`;
    statusEl.textContent = `当前：${tierLabel(entitlement.tier)} · ${photo} · 海报 ${entitlement.poster_credits} 次 · 短片 ${entitlement.video_credits} 次`;
    const info = getUserInfo();
    const userId = entitlement.user_id || info.user_id;
    userEl.textContent = userId ? `用户 ID：${userId}${info.recovery_code ? ` · 恢复码：${info.recovery_code}` : ''}` : '购买后会生成用户 ID 和恢复码。';
}

async function compressScreenshot(file) {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 900 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close?.();
    return canvas.toDataURL('image/jpeg', 0.72);
}

initEntitlements(render).catch(() => {
    statusEl.textContent = '权益读取失败，请刷新重试';
});

document.querySelectorAll('[data-buy]').forEach((button) => {
    button.addEventListener('click', async () => {
        try {
            currentOrder = await createOrder(button.dataset.buy);
            const names = { full: '全解锁', poster: '海报 1 次', video: '短片 1 次' };
            document.getElementById('payment-summary').textContent = `订单 ${currentOrder.order_id} · ${names[currentOrder.product]} · 请付 ¥${currentOrder.amount}`;
            document.querySelectorAll('#payment-panel img[data-src]').forEach((img) => {
                if (!img.getAttribute('src')) img.src = img.dataset.src;
            });
            document.getElementById('payment-panel').hidden = false;
            messageEl.textContent = '订单已创建，请扫码付款';
        } catch (error) {
            messageEl.textContent = error.message || '创建订单失败';
        }
    });
});

document.getElementById('payment-proof-btn').addEventListener('click', async () => {
    try {
        if (!currentOrder) throw new Error('请先选择购买项目');
        const file = document.getElementById('payment-proof').files?.[0];
        if (!file) throw new Error('请上传付款截图');
        await submitOrderProof(currentOrder.order_id, await compressScreenshot(file));
        messageEl.textContent = '付款截图已提交，等待审核';
    } catch (error) {
        messageEl.textContent = error.message || '提交失败';
    }
});

document.getElementById('order-status-btn').addEventListener('click', async () => {
    try {
        if (!currentOrder) throw new Error('请先选择购买项目');
        const data = await getOrderStatus(currentOrder.order_id);
        const labels = { pending: '待付款', proof_submitted: '审核中', approved: '已开通', rejected: '审核未通过' };
        messageEl.textContent = `订单状态：${labels[data.order.status] || data.order.status}`;
    } catch (error) {
        messageEl.textContent = error.message || '查询失败';
    }
});
