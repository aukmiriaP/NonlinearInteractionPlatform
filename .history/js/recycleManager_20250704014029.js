import { showConfirm } from './customDialogs.js';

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
        this.currentDragData = null; // 存储当前拖拽的卡片数据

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

    // 设置拖拽目标区域
    setupDropZones() {
        // 文本编辑区域作为文本卡片的拖拽目标
        const textEditArea = document.getElementById('paragraph-cards');
        if (textEditArea) {
            this.setupDropZone(textEditArea, 'text');
        }

        // 提示词卡片列表作为提示词卡片的拖拽目标
        const promptCardsList = document.querySelector('.prompt-cards');
        if (promptCardsList) {
            this.setupDropZone(promptCardsList, 'prompt');
        }
    }

    // 设置单个拖拽目标区域
    setupDropZone(element, targetType) {
        element.addEventListener('dragover', (e) => {
            e.preventDefault();

            // 检查是否是来自回收站的拖拽
            const isRecycleDrag = e.dataTransfer.types.includes('application/x-recycle-card') ||
                                  (this.currentDragData && this.currentDragData.source === 'recycle');

            if (isRecycleDrag) {
                // 检查类型匹配
                const dragCardType = e.dataTransfer.getData('application/x-recycle-card') ||
                                   (this.currentDragData && this.currentDragData.cardType);

                if (dragCardType === targetType) {
                    e.dataTransfer.dropEffect = 'move';
                    element.classList.add('drop-target-highlight');
                } else {
                    e.dataTransfer.dropEffect = 'none';
                }
            } else {
                e.dataTransfer.dropEffect = 'none';
            }
        });

        element.addEventListener('dragleave', (e) => {
            // 检查是否真的离开了目标区域
            if (!element.contains(e.relatedTarget)) {
                element.classList.remove('drop-target-highlight');
            }
        });

        element.addEventListener('drop', (e) => {
            e.preventDefault();
            element.classList.remove('drop-target-highlight');

            console.log('[RecycleManager] Drop event triggered');

            const dragData = this.getDragData(e);
            if (dragData && dragData.source === 'recycle') {
                console.log('[RecycleManager] Processing recycle drop:', dragData);
                // 检查类型匹配
                if ((targetType === 'text' && dragData.cardType === 'text') ||
                    (targetType === 'prompt' && dragData.cardType === 'prompt')) {
                    this.handleCardRestore(dragData, targetType, e);
                } else {
                    console.warn('[RecycleManager] Card type mismatch:', dragData.cardType, 'vs', targetType);
                }
            } else {
                console.warn('[RecycleManager] Invalid drag data:', dragData);
            }
        });
    }

    // 获取拖拽数据
    getDragData(e) {
        try {
            const dataString = e.dataTransfer.getData('text/plain');
            return JSON.parse(dataString);
        } catch (error) {
            return null;
        }
    }

    // 处理卡片恢复
    handleCardRestore(dragData, targetType, dropEvent) {
        const { cardId, cardType } = dragData;

        // 检查类型匹配
        if (cardType !== targetType) {
            console.warn('[RecycleManager] Card type mismatch:', cardType, 'vs', targetType);
            return;
        }

        if (cardType === 'text') {
            this.restoreTextCardToPosition(cardId, dropEvent);
        } else if (cardType === 'prompt') {
            this.restorePromptCardToList(cardId);
        }
    }

    // 恢复文本卡片到指定位置
    restoreTextCardToPosition(cardId, dropEvent) {
        const cardData = this.restoreTextCard(cardId);
        if (!cardData) return;

        // 检查ID冲突
        const existingCard = document.querySelector(`[data-card-id="${cardId}"]`);
        let finalId = cardId;

        if (existingCard) {
            // 生成新ID
            const maxId = window.markdownHandler ? window.markdownHandler.maxTextCardId : 0;
            finalId = `text_card_${maxId + 1}`;
            cardData.id = finalId;

            if (window.markdownHandler) {
                window.markdownHandler.maxTextCardId = maxId + 1;
            }
        }

        // 计算放置位置
        const container = document.getElementById('paragraph-cards');
        const containerRect = container.getBoundingClientRect();
        const x = dropEvent.clientX - containerRect.left - 150; // 卡片宽度的一半
        const y = dropEvent.clientY - containerRect.top - 50;   // 卡片高度的一半

        // 创建新卡片
        if (window.markdownHandler) {
            const newCard = window.markdownHandler.createCard(cardData.content, 0, null, null);
            newCard.dataset.cardId = finalId;
            newCard.style.left = Math.max(0, x) + 'px';
            newCard.style.top = Math.max(0, y) + 'px';

            // 恢复样式
            if (cardData.style) {
                if (cardData.style.backgroundColor) {
                    newCard.style.backgroundColor = cardData.style.backgroundColor;
                }
                if (cardData.style.borderColor) {
                    newCard.style.borderColor = cardData.style.borderColor;
                }
            }
        }

        console.log('[RecycleManager] Text card restored to position:', finalId);
    }

    // 恢复提示词卡片到列表
    restorePromptCardToList(cardId) {
        const cardData = this.restorePromptCard(cardId);
        if (!cardData) return;

        // 检查ID冲突
        let finalId = cardId;
        if (window.cardManager && window.cardManager.cards.has(cardId)) {
            // 生成新ID
            const maxId = window.cardManager.maxPromptCardId || 0;
            finalId = `prompt_${maxId + 1}`;
            cardData.id = finalId;

            window.cardManager.maxPromptCardId = maxId + 1;
        }

        // 创建新提示词卡片
        if (window.cardManager) {
            window.cardManager.addCard(cardData.title, cardData.prompt, finalId);
        }

        console.log('[RecycleManager] Prompt card restored to list:', finalId);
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
            console.log('[RecycleManager] Drag start:', element.dataset.cardId, element.dataset.cardType);
            element.classList.add('dragging');

            // 禁用遮罩层的pointer-events以允许拖拽穿透
            if (this.overlay) {
                this.overlay.classList.add('dragging-active');
            }

            // 设置拖拽数据
            const dragData = {
                cardId: element.dataset.cardId,
                cardType: element.dataset.cardType,
                source: 'recycle'
            };

            e.dataTransfer.setData('text/plain', JSON.stringify(dragData));
            e.dataTransfer.setData('application/x-recycle-card', element.dataset.cardType);
            e.dataTransfer.effectAllowed = 'move';

            // 存储当前拖拽的卡片信息到全局变量，以便在dragover中使用
            this.currentDragData = dragData;
        });

        element.addEventListener('dragend', () => {
            console.log('[RecycleManager] Drag end');
            element.classList.remove('dragging');

            // 恢复遮罩层的pointer-events
            if (this.overlay) {
                this.overlay.classList.remove('dragging-active');
            }

            this.currentDragData = null;
        });
    }

    // 清空回收站
    async clearAll() {
        const totalCount = this.deletedTextCards.size + this.deletedPromptCards.size;
        
        if (totalCount === 0) {
            return;
        }

        // 使用自定义确认对话框
        const confirmed = await showConfirm(`确定要永久删除回收站中的 ${totalCount} 个卡片吗？此操作无法撤销。`);
        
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
