// 回收站管理器
class RecycleManager {
    constructor() {
        this.deletedCards = [];
        this.isOpen = false;
        this.init();
    }

    init() {
        this.bindEvents();
        this.updateUI();
    }

    bindEvents() {
        // 回收站按钮点击事件
        const recycleBtn = document.getElementById('recycle-bin');
        if (recycleBtn) {
            recycleBtn.addEventListener('click', () => this.toggleSidebar());
        }

        // 关闭按钮点击事件
        const closeBtn = document.getElementById('recycle-close');
        if (closeBtn) {
            closeBtn.addEventListener('click', () => this.closeSidebar());
        }

        // 遮罩层点击事件
        const overlay = document.getElementById('recycle-overlay');
        if (overlay) {
            overlay.addEventListener('click', () => this.closeSidebar());
        }

        // ESC键关闭
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && this.isOpen) {
                this.closeSidebar();
            }
        });
    }

    // 添加卡片到回收站
    addCard(cardData) {
        const deleteTime = new Date();
        const recycleItem = {
            id: cardData.id,
            type: cardData.type,
            content: cardData.content,
            position: cardData.position || { x: 0, y: 0 },
            connections: cardData.connections || [],
            deleteTime: deleteTime,
            originalElement: cardData.element ? cardData.element.cloneNode(true) : null
        };

        this.deletedCards.unshift(recycleItem); // 添加到开头，最新删除的在前面
        this.updateUI();
        
        console.log(`[RecycleManager] Added ${cardData.type} card to recycle bin:`, cardData.id);
    }

    // 从回收站恢复卡片
    restoreCard(cardId) {
        const cardIndex = this.deletedCards.findIndex(card => card.id === cardId);
        if (cardIndex === -1) {
            console.error('[RecycleManager] Card not found in recycle bin:', cardId);
            return false;
        }

        const cardData = this.deletedCards[cardIndex];
        
        try {
            if (cardData.type === 'text') {
                this.restoreTextCard(cardData);
            } else if (cardData.type === 'prompt') {
                this.restorePromptCard(cardData);
            }

            // 从回收站移除
            this.deletedCards.splice(cardIndex, 1);
            this.updateUI();
            
            console.log(`[RecycleManager] Restored ${cardData.type} card:`, cardId);
            return true;
        } catch (error) {
            console.error('[RecycleManager] Failed to restore card:', error);
            return false;
        }
    }

    // 恢复文本卡片
    restoreTextCard(cardData) {
        if (!window.markdownHandler) {
            throw new Error('MarkdownHandler not available');
        }

        // 创建新的文本卡片
        const newCard = window.markdownHandler.createCard(cardData.content);

        // 恢复位置
        if (cardData.position && cardData.position.x !== undefined) {
            newCard.style.left = cardData.position.x + 'px';
            newCard.style.top = cardData.position.y + 'px';
        }

        // 如果需要使用原始ID，更新卡片ID
        if (!document.getElementById(cardData.id)) {
            newCard.id = cardData.id;
            newCard.dataset.cardId = cardData.id;

            // 更新端口的cardId
            const ports = newCard.querySelectorAll('.text-card-port, .text-card-chain-port');
            ports.forEach(port => {
                port.dataset.cardId = cardData.id;
            });
        }

        // 添加到容器
        window.markdownHandler.container.appendChild(newCard);
        window.markdownHandler.cards.push(newCard);
    }

    // 恢复提示词卡片
    restorePromptCard(cardData) {
        if (!window.cardManager) {
            throw new Error('CardManager not available');
        }

        // 解析内容（格式：title\n---\nprompt）
        const parts = cardData.content.split('\n---\n');
        const title = parts[0] || '未命名';
        const prompt = parts[1] || '';

        // 检查ID冲突
        let newId = cardData.id;
        if (document.getElementById(newId)) {
            newId = this.generateNewId('prompt');
        }

        // 创建新的提示词卡片
        const newCard = window.cardManager.addCard(title, prompt);

        // 恢复位置
        if (cardData.position && cardData.position.x !== undefined && newCard.element) {
            newCard.element.style.left = cardData.position.x + 'px';
            newCard.element.style.top = cardData.position.y + 'px';
        }

        // 如果需要使用原始ID，更新卡片ID
        if (newId !== cardData.id && !document.getElementById(cardData.id)) {
            const oldElement = newCard.element;
            oldElement.id = cardData.id;
            oldElement.dataset.cardId = cardData.id;

            // 更新管理器中的映射
            window.cardManager.cards.delete(newCard.id);
            window.cardManager.cards.set(cardData.id, newCard);
            newCard.id = cardData.id;
        }
    }

    // 生成新ID
    generateNewId(prefix) {
        let counter = 1;
        let newId;
        do {
            if (prefix === 'prompt') {
                newId = `prompt_${counter}`;
            } else if (prefix === 'text') {
                newId = `text_card_${counter}`;
            } else {
                newId = `${prefix}_${counter}`;
            }
            counter++;
        } while (document.getElementById(newId));
        return newId;
    }

    // 切换侧边栏显示
    toggleSidebar() {
        if (this.isOpen) {
            this.closeSidebar();
        } else {
            this.openSidebar();
        }
    }

    // 打开侧边栏
    openSidebar() {
        const sidebar = document.getElementById('recycle-sidebar');
        const overlay = document.getElementById('recycle-overlay');
        
        if (sidebar && overlay) {
            sidebar.classList.add('open');
            overlay.classList.add('show');
            this.isOpen = true;
            this.renderRecycleList();
        }
    }

    // 关闭侧边栏
    closeSidebar() {
        const sidebar = document.getElementById('recycle-sidebar');
        const overlay = document.getElementById('recycle-overlay');
        
        if (sidebar && overlay) {
            sidebar.classList.remove('open');
            overlay.classList.remove('show');
            this.isOpen = false;
        }
    }

    // 更新UI
    updateUI() {
        this.updateBadge();
        this.updateEmptyState();
    }

    // 更新徽章数量
    updateBadge() {
        const badge = document.getElementById('recycle-badge');
        if (badge) {
            const count = this.deletedCards.length;
            badge.textContent = count;
            badge.style.display = count > 0 ? 'flex' : 'none';
        }
    }

    // 更新空状态显示
    updateEmptyState() {
        const emptyDiv = document.getElementById('recycle-empty');
        const listDiv = document.getElementById('recycle-list');
        
        if (emptyDiv && listDiv) {
            if (this.deletedCards.length === 0) {
                emptyDiv.style.display = 'block';
                listDiv.style.display = 'none';
            } else {
                emptyDiv.style.display = 'none';
                listDiv.style.display = 'block';
            }
        }
    }

    // 渲染回收站列表
    renderRecycleList() {
        const listContainer = document.getElementById('recycle-list');
        if (!listContainer) return;

        listContainer.innerHTML = '';

        this.deletedCards.forEach(card => {
            const item = this.createRecycleItem(card);
            listContainer.appendChild(item);
        });
    }

    // 创建回收站项目
    createRecycleItem(cardData) {
        const item = document.createElement('div');
        item.className = 'recycle-item';
        item.dataset.cardId = cardData.id;

        const timeStr = this.formatTime(cardData.deleteTime);
        const contentPreview = this.getContentPreview(cardData.content);

        item.innerHTML = `
            <div class="recycle-item-header">
                <span class="recycle-item-id">${cardData.id}</span>
                <span class="recycle-item-type ${cardData.type}">${cardData.type === 'text' ? '文本' : '提示词'}</span>
            </div>
            <div class="recycle-item-content">${contentPreview}</div>
            <div class="recycle-item-actions">
                <span class="recycle-item-time">${timeStr}</span>
                <button class="recycle-restore-btn" data-card-id="${cardData.id}">恢复</button>
            </div>
        `;

        // 绑定恢复按钮事件
        const restoreBtn = item.querySelector('.recycle-restore-btn');
        restoreBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            this.restoreCard(cardData.id);
        });

        return item;
    }

    // 格式化时间
    formatTime(date) {
        const now = new Date();
        const diff = now - date;
        const minutes = Math.floor(diff / 60000);
        const hours = Math.floor(diff / 3600000);
        const days = Math.floor(diff / 86400000);

        if (minutes < 1) return '刚刚';
        if (minutes < 60) return `${minutes}分钟前`;
        if (hours < 24) return `${hours}小时前`;
        return `${days}天前`;
    }

    // 获取内容预览
    getContentPreview(content, maxLength = 100) {
        if (!content) return '(空内容)';
        return content.length > maxLength ? content.substring(0, maxLength) + '...' : content;
    }

    // 清空回收站
    clearAll() {
        this.deletedCards = [];
        this.updateUI();
        this.renderRecycleList();
    }

    // 获取回收站状态
    getStatus() {
        return {
            count: this.deletedCards.length,
            isOpen: this.isOpen,
            cards: this.deletedCards.map(card => ({
                id: card.id,
                type: card.type,
                deleteTime: card.deleteTime
            }))
        };
    }
}

// 导出到全局
window.RecycleManager = RecycleManager;
