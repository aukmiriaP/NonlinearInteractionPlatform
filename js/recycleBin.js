// 回收站管理器
export class RecycleBinManager {
    constructor() {
        this.recycleBin = {
            promptCards: new Map(), // 存储已删除的提示词卡片
            textCards: new Map()    // 存储已删除的文本卡片
        };
        
        this.sidebar = document.getElementById('recycle-sidebar');
        this.promptContainer = document.getElementById('recycled-prompt-cards');
        this.textContainer = document.getElementById('recycled-text-cards');
        
        this.setupEventListeners();
    }
    
    // 设置事件监听器
    setupEventListeners() {
        // 回收站按钮点击事件
        document.getElementById('recycle-bin').addEventListener('click', () => {
            this.toggleSidebar();
        });
        
        // 关闭按钮点击事件
        document.getElementById('close-recycle').addEventListener('click', () => {
            this.closeSidebar();
        });
        
        // 点击侧边栏外部关闭
        document.addEventListener('click', (e) => {
            if (this.sidebar.classList.contains('open') && 
                !this.sidebar.contains(e.target) && 
                !document.getElementById('recycle-bin').contains(e.target)) {
                this.closeSidebar();
            }
        });
    }
    
    // 切换侧边栏显示状态
    toggleSidebar() {
        if (this.sidebar.classList.contains('open')) {
            this.closeSidebar();
        } else {
            this.openSidebar();
        }
    }
    
    // 打开侧边栏
    openSidebar() {
        this.sidebar.classList.add('open');
        this.updateDisplay();
    }
    
    // 关闭侧边栏
    closeSidebar() {
        this.sidebar.classList.remove('open');
    }
    
    // 添加提示词卡片到回收站
    addPromptCard(cardId, cardData) {
        this.recycleBin.promptCards.set(cardId, {
            id: cardId,
            title: cardData.title,
            prompt: cardData.prompt,
            deletedAt: new Date().toISOString()
        });
        
        console.log(`[RecycleBin] Added prompt card to recycle bin: ${cardId}`);
        this.updateDisplay();
    }
    
    // 添加文本卡片到回收站
    addTextCard(cardId, cardData) {
        this.recycleBin.textCards.set(cardId, {
            id: cardId,
            content: cardData.content,
            color: cardData.color,
            deletedAt: new Date().toISOString()
        });
        
        console.log(`[RecycleBin] Added text card to recycle bin: ${cardId}`);
        this.updateDisplay();
    }
    
    // 从回收站恢复提示词卡片
    restorePromptCard(cardId) {
        const cardData = this.recycleBin.promptCards.get(cardId);
        if (!cardData) {
            console.error(`[RecycleBin] Prompt card not found in recycle bin: ${cardId}`);
            return false;
        }
        
        // 恢复到提示词卡片管理器
        if (window.cardManager) {
            const restoredCard = window.cardManager.restoreCard(cardId, cardData.title, cardData.prompt);
            if (restoredCard) {
                // 从回收站移除
                this.recycleBin.promptCards.delete(cardId);
                this.updateDisplay();
                console.log(`[RecycleBin] Restored prompt card: ${cardId}`);
                return true;
            }
        }
        
        return false;
    }
    
    // 从回收站恢复文本卡片
    restoreTextCard(cardId) {
        const cardData = this.recycleBin.textCards.get(cardId);
        if (!cardData) {
            console.error(`[RecycleBin] Text card not found in recycle bin: ${cardId}`);
            return false;
        }
        
        // 恢复到文本编辑区
        if (window.markdownHandler) {
            const restoredCard = window.markdownHandler.restoreCard(cardId, cardData.content, cardData.color, cardData.collapsed);
            if (restoredCard) {
                // 从回收站移除
                this.recycleBin.textCards.delete(cardId);
                this.updateDisplay();
                console.log(`[RecycleBin] Restored text card: ${cardId}`);
                return true;
            }
        }
        
        return false;
    }
    
    // 更新回收站显示
    updateDisplay() {
        this.updatePromptCardsDisplay();
        this.updateTextCardsDisplay();
    }
    
    // 更新提示词卡片显示
    updatePromptCardsDisplay() {
        // 清理现有卡片的事件监听器
        this.promptContainer.querySelectorAll('.recycled-card').forEach(cardElement => {
            this.removeScrollPreview(cardElement);
        });

        this.promptContainer.innerHTML = '';

        if (this.recycleBin.promptCards.size === 0) {
            this.promptContainer.innerHTML = '<div class="empty-recycle">暂无已删除的提示词卡片</div>';
            return;
        }

        this.recycleBin.promptCards.forEach((cardData, cardId) => {
            const cardElement = this.createRecycledPromptCardElement(cardData);
            this.promptContainer.appendChild(cardElement);
        });
    }
    
    // 更新文本卡片显示
    updateTextCardsDisplay() {
        // 清理现有卡片的事件监听器
        this.textContainer.querySelectorAll('.recycled-card').forEach(cardElement => {
            this.removeScrollPreview(cardElement);
        });

        this.textContainer.innerHTML = '';

        if (this.recycleBin.textCards.size === 0) {
            this.textContainer.innerHTML = '<div class="empty-recycle">暂无已删除的文本卡片</div>';
            return;
        }

        this.recycleBin.textCards.forEach((cardData, cardId) => {
            const cardElement = this.createRecycledTextCardElement(cardData);
            this.textContainer.appendChild(cardElement);
        });
    }
    
    // 创建回收站中的提示词卡片元素
    createRecycledPromptCardElement(cardData) {
        const cardElement = document.createElement('div');
        cardElement.className = 'recycled-card recycled-prompt-card';
        // 将ID存储在data属性中，不显示在界面上
        cardElement.dataset.cardId = cardData.id;

        cardElement.innerHTML = `
            <div class="card-header">
                <div class="card-title">${this.escapeHtml(cardData.title)}</div>
                <button class="restore-btn" onclick="window.recycleBinManager.restorePromptCard('${cardData.id}')">恢复</button>
            </div>
            <div class="card-content">${this.escapeHtml(cardData.prompt)}</div>
        `;

        // 添加滚轮预览功能
        this.addScrollPreview(cardElement);

        return cardElement;
    }
    
    // 创建回收站中的文本卡片元素
    createRecycledTextCardElement(cardData) {
        const cardElement = document.createElement('div');
        cardElement.className = 'recycled-card recycled-text-card';
        // 将ID存储在data属性中，不显示在界面上
        cardElement.dataset.cardId = cardData.id;

        // 设置背景颜色
        if (cardData.color) {
            cardElement.style.backgroundColor = cardData.color;
        }

        cardElement.innerHTML = `
            <div class="card-header">
                <div class="card-title-placeholder"></div>
                <button class="restore-btn" onclick="window.recycleBinManager.restoreTextCard('${cardData.id}')">恢复</button>
            </div>
            <div class="card-content"></div>
        `;

        // 使用Markdown渲染器渲染内容
        const contentElement = cardElement.querySelector('.card-content');
        if (window.markdownRenderer) {
            window.markdownRenderer.renderToTextCard(cardData.content, contentElement);
        } else {
            contentElement.textContent = cardData.content;
        }

        // 添加滚轮预览功能
        this.addScrollPreview(cardElement);

        return cardElement;
    }
    
    // HTML转义函数
    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }
    
    // 获取回收站统计信息
    getStats() {
        return {
            promptCards: this.recycleBin.promptCards.size,
            textCards: this.recycleBin.textCards.size,
            total: this.recycleBin.promptCards.size + this.recycleBin.textCards.size
        };
    }

    // 添加滚轮预览功能
    addScrollPreview(cardElement) {
        const contentElement = cardElement.querySelector('.card-content');
        if (!contentElement) return;

        // 检查内容是否超出容器高度
        const checkOverflow = () => {
            return contentElement.scrollHeight > contentElement.clientHeight;
        };

        // 鼠标进入卡片时的处理
        const handleMouseEnter = () => {
            if (checkOverflow()) {
                // 重置滚动位置到顶部
                contentElement.scrollTop = 0;
                // 启用滚动
                contentElement.style.overflowY = 'auto';
            }
        };

        // 鼠标离开卡片时的处理
        const handleMouseLeave = () => {
            // 重置滚动位置到顶部
            contentElement.scrollTop = 0;
            // 禁用滚动，恢复省略号效果
            contentElement.style.overflowY = 'hidden';
        };

        // 滚轮事件处理
        const handleWheel = (e) => {
            if (checkOverflow()) {
                // 阻止事件冒泡，防止影响页面滚动
                e.stopPropagation();

                // 计算滚动距离
                const delta = e.deltaY;
                const scrollStep = 20; // 每次滚动的像素数

                // 执行滚动
                contentElement.scrollTop += delta > 0 ? scrollStep : -scrollStep;

                // 防止默认滚动行为
                e.preventDefault();
            }
        };

        // 绑定事件
        cardElement.addEventListener('mouseenter', handleMouseEnter);
        cardElement.addEventListener('mouseleave', handleMouseLeave);
        cardElement.addEventListener('wheel', handleWheel, { passive: false });

        // 存储事件处理器引用，以便后续清理
        cardElement._scrollPreviewHandlers = {
            mouseenter: handleMouseEnter,
            mouseleave: handleMouseLeave,
            wheel: handleWheel
        };
    }

    // 清理滚轮预览功能（在卡片被移除时调用）
    removeScrollPreview(cardElement) {
        if (cardElement._scrollPreviewHandlers) {
            cardElement.removeEventListener('mouseenter', cardElement._scrollPreviewHandlers.mouseenter);
            cardElement.removeEventListener('mouseleave', cardElement._scrollPreviewHandlers.mouseleave);
            cardElement.removeEventListener('wheel', cardElement._scrollPreviewHandlers.wheel);
            delete cardElement._scrollPreviewHandlers;
        }
    }

    // 清空回收站
    clearRecycleBin() {
        this.recycleBin.promptCards.clear();
        this.recycleBin.textCards.clear();
        this.updateDisplay();
        console.log('[RecycleBin] Recycle bin cleared');
    }
}

// 创建全局回收站管理器实例
window.recycleBinManager = new RecycleBinManager();
