// 回收站管理器
export class RecycleManager {
    constructor() {
        this.deletedTextCards = new Map();
        this.deletedPromptCards = new Map();
        this.isOpen = false;
        this.sidebar = null;
        this.overlay = null;
        this.recycleButton = null;
        this.countBadge = null;
        
        this.init();
    }

    init() {
        this.sidebar = document.getElementById('recycle-sidebar');
        this.overlay = this.sidebar.querySelector('.recycle-overlay');
        this.recycleButton = document.getElementById('recycle-bin');
        this.countBadge = document.getElementById('recycle-count');

        this.setupEventListeners();
        this.setupDropZones();
        this.updateCountBadge();
    }

    setupEventListeners() {
        // 回收站按钮点击
        this.recycleButton.addEventListener('click', () => {
            this.toggle();
        });

        // 遮罩层点击关闭
        this.overlay.addEventListener('click', () => {
            this.close();
        });

        // 关闭按钮点击
        document.getElementById('close-recycle').addEventListener('click', () => {
            this.close();
        });

        // 清空回收站按钮
        document.getElementById('clear-recycle').addEventListener('click', () => {
            this.clearAll();
        });

        // ESC键关闭
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && this.isOpen) {
                this.close();
            }
        });
    }

    // 切换侧边栏显示状态
    toggle() {
        if (this.isOpen) {
            this.close();
        } else {
            this.open();
        }
    }

    // 打开侧边栏
    open() {
        this.isOpen = true;
        this.sidebar.classList.add('open');
        this.renderRecycledCards();
        document.body.style.overflow = 'hidden'; // 防止背景滚动
    }

    // 关闭侧边栏
    close() {
        this.isOpen = false;
        this.sidebar.classList.remove('open');
        document.body.style.overflow = ''; // 恢复滚动
    }

    // 添加文本卡片到回收站
    addTextCard(cardData) {
        const recycleData = {
            ...cardData,
            deletedAt: new Date().toISOString(),
            type: 'text'
        };
        
        this.deletedTextCards.set(cardData.id, recycleData);
        this.updateCountBadge();
        
        console.log('[RecycleManager] Text card added to recycle bin:', cardData.id);
    }

    // 添加提示词卡片到回收站
    addPromptCard(cardData) {
        const recycleData = {
            ...cardData,
            deletedAt: new Date().toISOString(),
            type: 'prompt'
        };
        
        this.deletedPromptCards.set(cardData.id, recycleData);
        this.updateCountBadge();
        
        console.log('[RecycleManager] Prompt card added to recycle bin:', cardData.id);
    }

    // 从回收站恢复文本卡片
    restoreTextCard(cardId) {
        const cardData = this.deletedTextCards.get(cardId);
        if (!cardData) return null;

        this.deletedTextCards.delete(cardId);
        this.updateCountBadge();
        this.renderRecycledCards();
        
        console.log('[RecycleManager] Text card restored:', cardId);
        return cardData;
    }

    // 从回收站恢复提示词卡片
    restorePromptCard(cardId) {
        const cardData = this.deletedPromptCards.get(cardId);
        if (!cardData) return null;

        this.deletedPromptCards.delete(cardId);
        this.updateCountBadge();
        this.renderRecycledCards();
        
        console.log('[RecycleManager] Prompt card restored:', cardId);
        return cardData;
    }

    // 更新数量徽章
    updateCountBadge() {
        const totalCount = this.deletedTextCards.size + this.deletedPromptCards.size;
        
        if (totalCount > 0) {
            this.countBadge.textContent = totalCount;
            this.countBadge.style.display = 'flex';
        } else {
            this.countBadge.style.display = 'none';
        }
    }

    // 渲染回收站中的卡片
    renderRecycledCards() {
        this.renderTextCards();
        this.renderPromptCards();
    }

    // 渲染文本卡片
    renderTextCards() {
        const container = document.getElementById('recycled-text-cards');
        container.innerHTML = '';

        // 按删除时间排序（最新的在前）
        const sortedCards = Array.from(this.deletedTextCards.values())
            .sort((a, b) => new Date(b.deletedAt) - new Date(a.deletedAt));

        sortedCards.forEach(cardData => {
            const cardElement = this.createRecycledTextCardElement(cardData);
            container.appendChild(cardElement);
        });
    }

    // 渲染提示词卡片
    renderPromptCards() {
        const container = document.getElementById('recycled-prompt-cards');
        container.innerHTML = '';

        // 按删除时间排序（最新的在前）
        const sortedCards = Array.from(this.deletedPromptCards.values())
            .sort((a, b) => new Date(b.deletedAt) - new Date(a.deletedAt));

        sortedCards.forEach(cardData => {
            const cardElement = this.createRecycledPromptCardElement(cardData);
            container.appendChild(cardElement);
        });
    }

    // 创建回收站中的文本卡片元素
    createRecycledTextCardElement(cardData) {
        const element = document.createElement('div');
        element.className = 'recycled-card';
        element.draggable = true;
        element.dataset.cardId = cardData.id;
        element.dataset.cardType = 'text';

        const preview = cardData.content.length > 100 
            ? cardData.content.substring(0, 100) + '...' 
            : cardData.content;

        const deletedTime = new Date(cardData.deletedAt).toLocaleString('zh-CN');

        element.innerHTML = `
            <h5>文本卡片 #${cardData.id}</h5>
            <div class="card-preview">${this.escapeHtml(preview)}</div>
            <div class="card-meta">
                <span>删除时间: ${deletedTime}</span>
            </div>
            <div class="restore-hint">拖拽到文本编辑区恢复</div>
        `;

        this.setupCardDragEvents(element);
        return element;
    }

    // 创建回收站中的提示词卡片元素
    createRecycledPromptCardElement(cardData) {
        const element = document.createElement('div');
        element.className = 'recycled-card';
        element.draggable = true;
        element.dataset.cardId = cardData.id;
        element.dataset.cardType = 'prompt';

        const preview = cardData.prompt.length > 100 
            ? cardData.prompt.substring(0, 100) + '...' 
            : cardData.prompt;

        const deletedTime = new Date(cardData.deletedAt).toLocaleString('zh-CN');

        element.innerHTML = `
            <h5>${this.escapeHtml(cardData.title)}</h5>
            <div class="card-preview">${this.escapeHtml(preview)}</div>
            <div class="card-meta">
                <span>删除时间: ${deletedTime}</span>
            </div>
            <div class="restore-hint">拖拽到提示词列表恢复</div>
        `;

        this.setupCardDragEvents(element);
        return element;
    }

    // 设置卡片拖拽事件
    setupCardDragEvents(element) {
        element.addEventListener('dragstart', (e) => {
            element.classList.add('dragging');
            e.dataTransfer.setData('text/plain', JSON.stringify({
                cardId: element.dataset.cardId,
                cardType: element.dataset.cardType,
                source: 'recycle'
            }));
            e.dataTransfer.effectAllowed = 'move';
        });

        element.addEventListener('dragend', () => {
            element.classList.remove('dragging');
        });
    }

    // 清空回收站
    async clearAll() {
        const totalCount = this.deletedTextCards.size + this.deletedPromptCards.size;
        
        if (totalCount === 0) {
            return;
        }

        // 使用自定义确认对话框
        const confirmed = await window.showConfirm(`确定要永久删除回收站中的 ${totalCount} 个卡片吗？此操作无法撤销。`);
        
        if (confirmed) {
            this.deletedTextCards.clear();
            this.deletedPromptCards.clear();
            this.updateCountBadge();
            this.renderRecycledCards();
            
            console.log('[RecycleManager] Recycle bin cleared');
        }
    }

    // HTML转义
    escapeHtml(unsafe) {
        return unsafe
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#039;");
    }

    // 获取回收站统计信息
    getStats() {
        return {
            textCards: this.deletedTextCards.size,
            promptCards: this.deletedPromptCards.size,
            total: this.deletedTextCards.size + this.deletedPromptCards.size
        };
    }
}
