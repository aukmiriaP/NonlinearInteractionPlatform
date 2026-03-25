import { showAlert, showConfirm } from './customDialogs.js';
// 生成唯一ID的辅助函数
function generateUniqueId(prefix = 'card') {
    return `${prefix}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

// 防抖函数
function debounce(func, wait) {
    let timeout;
    return function executedFunction(...args) {
        const later = () => {
            clearTimeout(timeout);
            func(...args);
        };
        clearTimeout(timeout);
        timeout = setTimeout(later, wait);
    };
}

// 提示词卡片类
export class PromptCard {
    constructor(id, title, prompt, placeholders = []) {
        this.id = id;
        this.title = title;
        this.prompt = prompt;
        this.placeholders = ['INPUT_TEXT'];  // 默认只有一个输入端口
        this.connections = new Array(this.placeholders.length).fill(null);
        this.element = this.createCardElement();
        this.setupDragHandlers();
    }

    setupDragHandlers() {
        // 默认情况下卡片不可拖拽
        this.element.setAttribute('draggable', 'false');
        // 标志变量，记录是否允许拖拽
        this.isDragAllowed = false;

        // 添加mousedown事件处理
        this.element.addEventListener('mousedown', (e) => {
            // 检查是否点击的是标题区域
            const titleElement = e.target.closest('h3');
            const isClickingTitle = titleElement && titleElement.parentElement === this.element;

            // 如果点击的是连接端口或端口容器，则阻止拖拽
            if (e.target.closest('.connection-port') || e.target.closest('.port-container')) {
                this.element.setAttribute('draggable', 'false');
                this.isDragAllowed = false;
                return;
            }

            // 只有点击标题区域时才允许拖拽
            if (isClickingTitle) {
                this.element.setAttribute('draggable', 'true');
                this.isDragAllowed = true;
                console.log('[PromptCard] Title clicked, drag enabled for card:', this.id);
            } else {
                this.element.setAttribute('draggable', 'false');
                this.isDragAllowed = false;
                console.log('[PromptCard] Non-title area clicked, drag disabled for card:', this.id);
            }
        });

        this.element.addEventListener('dragstart', (e) => {
            // 使用标志变量检查是否允许拖拽
            if (!this.isDragAllowed) {
                e.preventDefault();
                console.log('[PromptCard] Drag prevented - not allowed for card:', this.id);
                return;
            }

            e.stopPropagation();
            this.element.classList.add('dragging');
            e.dataTransfer.setData('text/plain', this.id);
            e.dataTransfer.effectAllowed = 'move';

            // 开始拖拽时记录初始位置
            this.dragStartTime = Date.now();
            console.log('[PromptCard] Drag started for card:', this.id);
        });

        // 添加drag事件监听，在拖拽过程中实时更新连线
        this.element.addEventListener('drag', (e) => {
            // 防止过于频繁的更新，使用节流
            if (!this.lastDragUpdate || Date.now() - this.lastDragUpdate > 16) { // 约60fps
                this.lastDragUpdate = Date.now();

                // 更新连接线位置
                if (window.connectionManager) {
                    window.connectionManager.updateConnections();
                }
            }
        });

        this.element.addEventListener('dragend', (e) => {
            this.element.classList.remove('dragging');

            // 拖拽结束后再次更新连线，确保位置准确
            setTimeout(() => {
                if (window.connectionManager) {
                    window.connectionManager.updateConnections();
                    console.log('[PromptCard] Drag ended, connections updated for card:', this.id);
                }
            }, 10);
        });
        
        // 添加mouseup事件处理，恢复draggable属性
        this.element.addEventListener('mouseup', () => {
            this.element.setAttribute('draggable', 'true');
        });
        
        // 添加mouseleave事件处理，确保鼠标离开时恢复draggable属性
        this.element.addEventListener('mouseleave', () => {
            this.element.setAttribute('draggable', 'true');
        });
    }

    // 检测提示词中的占位符
    detectPlaceholders(text) {
        // 不再检测占位符，始终返回标准输入端口
        return ['INPUT_TEXT'];
    }

    // 更新卡片内容
    updateContent(title, prompt) {
        this.title = title;
        this.prompt = prompt;
        
        // 不再需要重新检测占位符和重建端口
        // 占位符保持不变
        this.placeholders = ['INPUT_TEXT'];
        
        // 仅当端口不存在时才创建（避免移除现有连接）
        const portContainer = this.element.querySelector('.port-container');
        if (portContainer && !portContainer.querySelector('.connection-port')) {
            this.createPorts(portContainer);
        }

        // 更新显示内容
        this.element.querySelector('h3').textContent = this.title;
        this.element.querySelector('.card-prompt').innerHTML = this.prompt;
    }

    createCardElement() {
        const card = document.createElement('div');
        card.className = 'prompt-card';
        card.id = this.id;
        
        // 创建卡片内容，使用HTML转义来防止XSS攻击
        const escapeHtml = (unsafe) => {
            return unsafe
                .replace(/&/g, "&amp;")
                .replace(/</g, "&lt;")
                .replace(/>/g, "&gt;")
                .replace(/"/g, "&quot;")
                .replace(/'/g, "&#039;");
        };
        
        card.innerHTML = `
            <div class="card-actions">
                <button class="edit-btn">✎</button>
                <button class="delete-btn">✕</button>
            </div>
            <h3>${escapeHtml(this.title)}</h3>
            <div class="card-prompt">${this.prompt}</div>
            <div class="port-container"></div>
        `;

        // 创建端口
        const portContainer = card.querySelector('.port-container');
        this.createPorts(portContainer);

        // 添加编辑按钮事件
        const editBtn = card.querySelector('.edit-btn');
        editBtn.onclick = (e) => {
            e.stopPropagation();
            if (window.cardManager) {
                window.cardManager.showEditDialog(this.id);
            }
        };

        // 添加删除按钮事件
        const deleteBtn = card.querySelector('.delete-btn');
        deleteBtn.onclick = (e) => {
            e.stopPropagation();
            showConfirm('确定要删除这个提示词卡片吗？').then((confirmed) => {
                if (confirmed) {
                    // 删除所有连接端口的连接
                    const ports = card.querySelectorAll('.connection-port');
                    if (window.connectionManager) {
                        ports.forEach(port => {
                            window.connectionManager.removePortConnection(port);
                        });
                    }

                    // 从卡片管理器中移除
                    window.cardManager.deleteCard(this.id);
                }
            });
        };

        // 添加双击编辑功能到卡片主体部分
        const cardPrompt = card.querySelector('.card-prompt');
        cardPrompt.addEventListener('dblclick', (e) => {
            e.stopPropagation();

            // 调用编辑对话框
            if (window.cardManager) {
                window.cardManager.showEditDialog(this.id);
            }
        });

        return card;
    }

    // 创建端口
    createPorts(container) {
        // 只创建一个标准输入端口
        const port = document.createElement('div');
        port.className = 'connection-port';
        port.dataset.portId = `${this.id}_port_1`;
        
        // 添加 SVG 内容
        port.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
            <path d="M 285.289001 471.220001 L 285.289001 512 L 226.710999 512 L 226.710999 471.220001 L 208.067993 471.220001 C 193.807007 471.220001 182.238998 459.653015 182.238998 445.391998 L 182.238998 369.692993 C 134.914001 348.251007 101.968002 300.639008 101.968002 245.307007 L 101.968002 188.338013 L 101.969002 188.338013 L 101.969002 121.496002 L 158.378006 121.496002 L 158.378006 13.533997 C 158.378006 6.059998 164.431 0 171.904999 0 L 193.526993 0 C 201.001007 0 207.054001 6.059998 207.052994 13.533997 L 207.052994 121.496002 L 304.945007 121.496002 L 304.945007 13.533997 C 304.945007 6.059998 311.005005 0 318.471985 0 L 340.10199 0 C 347.569 0 353.622009 6.059998 353.622009 13.533997 L 353.622009 121.496002 L 410.032013 121.496002 L 410.032013 203.458008 L 410.031006 203.458008 L 410.031006 245.307007 C 410.031006 300.639008 377.09201 348.252014 329.76001 369.692993 L 329.76001 445.391998 C 329.76001 459.653015 318.199005 471.220001 303.931 471.220001 L 285.289001 471.220001 Z"/>
        </svg>`;
        
        // 添加标准提示文本
        const label = document.createElement('span');
        label.className = 'port-label';
        label.textContent = '连接文本';  // 更友好的显示文本
        
        port.appendChild(label);
        container.appendChild(port);
    }

    // 检查所有端口是否都已连接
    areAllPortsConnected() {
        return this.connections.every(connection => {
            // 支持数组形式的连接
            if (Array.isArray(connection)) {
                return connection.length > 0;
            }
            // 兼容旧版本
            return connection !== null;
        });
    }

    // 获取未连接的端口序号
    getUnconnectedPorts() {
        return this.connections
            .map((connection, index) => connection === null ? this.placeholders[index] : null)
            .filter(index => index !== null);
    }

    // 更新连接状态
    updateConnection(portIndex, content, connectionId) {
        // 初始化连接数组（如果不存在）
        if (!Array.isArray(this.connections[portIndex])) {
            this.connections[portIndex] = [];
        }
        
        // 添加新连接
        this.connections[portIndex].push({ 
            content, 
            connectionId 
        });
    }

    // 移除连接状态
    removeConnection(portIndex, connectionId) {
        if (Array.isArray(this.connections[portIndex])) {
            // 如果提供了连接 ID，只移除特定连接
            if (connectionId) {
                this.connections[portIndex] = this.connections[portIndex].filter(
                    connection => connection.connectionId !== connectionId
                );
            } else {
                // 否则清空所有连接
                this.connections[portIndex] = [];
            }
        } else {
            // 兼容旧版本
            this.connections[portIndex] = [];
        }
    }

    // 获取替换了占位符的提示词
    getPromptWithConnections(textCard) {
        // 如果没有指定特定文本卡片，则检查是否有连接
        if (!textCard) {
            if (!this.areAllPortsConnected()) {
                const unconnectedPorts = this.getUnconnectedPorts();
                throw new Error(`请连接输入文本`);
            }
            // 返回 null，表示后续代码需要单独处理每个连接
            return null;
        }
        
        // 针对特定文本卡片生成 Prompt
        let result = this.prompt;
        
        // 获取文本卡片内容，包括其链式连接的所有卡片
        const chainedContents = this.getChainedContents(textCard);
        const inputText = chainedContents.length > 0 ? chainedContents.join('\n\n') : '';
        
        // 检查是否包含 {{INPUT_TEXT}} 占位符
        if (result.includes('{{INPUT_TEXT}}')) {
            // 如果包含，则替换
            result = result.replace(/\{\{INPUT_TEXT\}\}/g, inputText);
        } else {
            // 如果不包含，则追加到末尾
            result += '\n\n' + inputText;
        }
        
        return result;
    }

    // 获取连接到指定端口的文本卡片
    getConnectedTextCard(portIndex) {
        const port = this.element.querySelector(`[data-port-id="${this.id}_port_${portIndex + 1}"]`);
        if (!port) return null;

        const connectionId = window.connectionManager.portConnections.get(port.dataset.portId);
        if (!connectionId) return null;

        const connection = window.connectionManager.connections.get(connectionId);
        if (!connection) return null;

        return connection.endPort.closest('.paragraph-card');
    }

    // 获取所有链式连接的文本内容
    getChainedContents(startCard) {
        const contents = [];
        let currentCard = startCard;
        const visited = new Set();

        while (currentCard && !visited.has(currentCard.dataset.cardId)) {
            visited.add(currentCard.dataset.cardId);
            
            // 添加当前卡片的文本内容
            const content = currentCard.querySelector('.card-content').textContent.trim();
            if (content) {
                contents.push(content);
            }

            // 查找下一个链接的卡片
            const chainPort = currentCard.querySelector('.text-card-chain-port');
            if (!chainPort) break;

            // 查找从当前卡片的链接端口出发的连接
            const portId = chainPort.dataset.cardId;
            const connectionId = window.connectionManager.portConnections.get(portId);
            if (!connectionId) break;

            const connection = window.connectionManager.connections.get(connectionId);
            if (!connection) break;

            currentCard = connection.endPort.closest('.paragraph-card');
            if (visited.has(currentCard?.dataset.cardId)) break;
        }

        return contents;
    }

    // 新增方法：获取某个端口的所有连接的文本卡片
    getAllConnectedTextCards(portIndex) {
        const port = this.element.querySelector(`[data-port-id="${this.id}_port_${portIndex + 1}"]`);
        if (!port) return [];
        
        const connections = window.connectionManager.portConnections.get(port.dataset.portId);
        if (!connections) return [];
        
        const textCards = [];
        
        // 处理单个连接（兼容旧版本）
        if (!Array.isArray(connections)) {
            const connection = window.connectionManager.connections.get(connections);
            if (connection) {
                const textCard = connection.endPort.closest('.paragraph-card');
                if (textCard) textCards.push(textCard);
            }
        } else {
            // 处理多个连接
            connections.forEach(connectionId => {
                const connection = window.connectionManager.connections.get(connectionId);
                if (connection) {
                    const textCard = connection.endPort.closest('.paragraph-card');
                    if (textCard) textCards.push(textCard);
                }
            });
        }
        
        return textCards;
    }
}

// 提示词卡片管理器
export class PromptCardManager {
    constructor(containerElement) {
        this.container = containerElement;
        this.cards = new Map();
        this.selectedCards = new Set();
        this.onCardSelected = null;
        this.maxPromptCardId = 0; // 跟踪最大提示词卡片ID
        this.debouncedSelect = debounce(this.selectCard.bind(this), 100);
        this.setupContainerDragHandlers();
        this.setupEventListeners();
        this.loadCardsOrder(); // 加载卡片顺序
        this.initializeMaxPromptCardId(); // 初始化最大提示词卡片ID
    }
    
    // 初始化最大提示词卡片ID
    initializeMaxPromptCardId() {
        let maxId = 0;
        this.cards.forEach((card, id) => {
            if (id.startsWith('prompt_')) {
                const idNum = parseInt(id.replace('prompt_', ''));
                if (!isNaN(idNum) && idNum > maxId) {
                    maxId = idNum;
                }
            }
        });
        this.maxPromptCardId = maxId;
    }
    
    setupContainerDragHandlers() {
        this.container.addEventListener('dragover', (e) => {
            e.preventDefault();
            const draggingCard = this.container.querySelector('.dragging');
            if (!draggingCard) return;

            // 清理所有现有的drag-over样式
            this.container.querySelectorAll('.drag-over').forEach(card => {
                card.classList.remove('drag-over');
            });

            const insertPosition = this.getInsertPosition(e.clientY);
            if (insertPosition.beforeCard) {
                // 在指定卡片前显示插入指示器
                insertPosition.beforeCard.classList.add('drag-over');
            }
            // 如果是插入到末尾，不需要特殊的视觉指示器
        });

        this.container.addEventListener('drop', (e) => {
            e.preventDefault();
            const draggedId = e.dataTransfer.getData('text/plain');
            const draggingCard = document.getElementById(draggedId);
            if (!draggingCard) return;

            const insertPosition = this.getInsertPosition(e.clientY);

            if (insertPosition.beforeCard) {
                // 插入到指定卡片之前
                insertPosition.beforeCard.parentNode.insertBefore(draggingCard, insertPosition.beforeCard);
            } else {
                // 插入到容器末尾
                this.container.appendChild(draggingCard);
            }

            // 清理所有drag-over样式
            this.container.querySelectorAll('.drag-over').forEach(card => {
                card.classList.remove('drag-over');
            });

            // 保存新的顺序
            this.saveCardsOrder();
        });

        this.container.addEventListener('dragleave', () => {
            this.container.querySelectorAll('.drag-over').forEach(card => {
                card.classList.remove('drag-over');
            });
        });
    }

    getInsertPosition(y) {
        const cards = [...this.container.querySelectorAll('.prompt-card:not(.dragging)')];

        // 如果没有其他卡片，插入到容器开头
        if (cards.length === 0) {
            return { beforeCard: null };
        }

        // 遍历所有卡片，找到合适的插入位置
        for (let i = 0; i < cards.length; i++) {
            const card = cards[i];
            const box = card.getBoundingClientRect();
            const cardMiddle = box.top + box.height / 2;

            // 如果鼠标在当前卡片的上半部分，插入到当前卡片之前
            if (y < cardMiddle) {
                return { beforeCard: card };
            }
        }

        // 如果鼠标在所有卡片下方，插入到末尾
        return { beforeCard: null };
    }

    saveCardsOrder() {
        // 获取所有卡片的新顺序
        const newOrder = [...this.container.querySelectorAll('.prompt-card')].map(card => card.id);
        
        // 可以将顺序保存到localStorage或发送到服务器
        localStorage.setItem('promptCardsOrder', JSON.stringify(newOrder));
    }

    // 在初始化时加载保存的顺序
    loadCardsOrder() {
        const savedOrder = localStorage.getItem('promptCardsOrder');
        if (savedOrder) {
            const order = JSON.parse(savedOrder);
            order.forEach(id => {
                const card = document.getElementById(id);
                if (card) {
                    this.container.appendChild(card);
                }
            });
        }
    }

    // 检查ID是否已存在
    isIdExists(id) {
        return this.cards.has(id) || document.getElementById(id) !== null;
    }

    // 添加新卡片
    addCard(title, prompt) {
        // 使用最大ID值+1作为新卡片的ID
        this.maxPromptCardId++;
        const id = `prompt_${this.maxPromptCardId}`;
        
        const card = new PromptCard(id, title, prompt);
        this.cards.set(id, card);
        this.container.appendChild(card.element);

        // 为新卡片添加点击事件监听器
        card.element.addEventListener('click', (event) => {
            event.stopPropagation(); 
            this.selectCard(id, event); 
        });
        
        // 记录创建操作
        if (typeof window.logEditOperation === 'function') {
            window.logEditOperation(
                id,
                'prompt',
                'create',
                null,
                { title: title, prompt: prompt }
            );
        }

        // 添加新卡片后更新连线位置
        setTimeout(() => {
            if (window.connectionManager) {
                window.connectionManager.updateConnections();
                console.log('[PromptCard] New card added, connections updated');
            }
        }, 10);

        return card;
    }

    // 删除卡片
    deleteCard(cardId) {
        const card = this.cards.get(cardId);
        if (card) {
            // 记录删除前的内容
            const oldTitle = card.title;
            const oldPrompt = card.prompt;

            // 获取卡片位置信息
            const rect = card.element.getBoundingClientRect();
            const position = {
                x: parseInt(card.element.style.left) || rect.left,
                y: parseInt(card.element.style.top) || rect.top
            };

            // 添加到回收站
            if (window.recycleManager) {
                const cardData = {
                    id: cardId,
                    type: 'prompt',
                    content: `${oldTitle}\n---\n${oldPrompt}`,
                    position: position,
                    connections: [], // TODO: 保存连接信息
                    element: card.element
                };
                window.recycleManager.addCard(cardData);
            }

            // 从选中集合中移除
            this.selectedCards.delete(card);

            // 移除卡片元素
            card.element.remove();

            // 从管理器中移除
            this.cards.delete(cardId);

            // 更新卡片顺序
            this.saveCardsOrder();

            // 触发选中状态更新的回调
            if (this.onCardSelected) {
                this.onCardSelected(this.selectedCards.size > 0);
            }

            // 记录删除操作
            if (typeof window.logEditOperation === 'function') {
                window.logEditOperation(
                    cardId,
                    'prompt',
                    'delete',
                    { title: oldTitle, prompt: oldPrompt },
                    null
                );
            }
        }
    }

    // 编辑卡片
    editCard(cardId, title, prompt) {
        const card = this.cards.get(cardId);
        if (card) {
            // 记录编辑前的内容
            const oldTitle = card.title;
            const oldPrompt = card.prompt;
            
            // 更新内容
            card.updateContent(title, prompt);
            
            // 记录编辑操作
            if (typeof window.logEditOperation === 'function') {
                window.logEditOperation(
                    cardId,
                    'prompt',
                    'edit',
                    { title: oldTitle, prompt: oldPrompt },
                    { title: title, prompt: prompt }
                );
            }
        }
    }

    // 修改卡片选择方法，支持多选
    selectCard(cardId, event) {
        const card = this.cards.get(cardId);
        if (!card) return;

        // 检查卡片当前是否已被选中
        const isCurrentlySelected = this.selectedCards.has(card);
        
        // 使用传入的 event.ctrlKey
        if (event && event.ctrlKey) {
            // Ctrl+点击：切换当前卡片的选中状态
            if (isCurrentlySelected) {
                this.selectedCards.delete(card);
                card.element.classList.remove('selected');
            } else {
                this.selectedCards.add(card);
                card.element.classList.add('selected');
            }
        } else {
            // 普通点击：检查当前点击的卡片是否已经是唯一选中的卡片
            if (this.selectedCards.size === 1 && isCurrentlySelected) {
                // 如果是唯一选中的卡片，则取消选中
                this.selectedCards.delete(card);
                card.element.classList.remove('selected');
            } else {
                // 否则，清除所有选中，然后选中当前卡片
                this.selectedCards.forEach(selectedCard => {
                    selectedCard.element.classList.remove('selected');
                });
                this.selectedCards.clear();

                this.selectedCards.add(card);
                card.element.classList.add('selected');
            }
        }

        // 更新外部回调
        if (this.onCardSelected) {
            this.onCardSelected(this.selectedCards.size > 0);
        }
        
        // 保存卡片顺序
        this.saveCardsOrder();
    }

    // 获取所有选中的卡片
    getSelectedCards() {
        return Array.from(this.selectedCards);
    }

    // 获取选中卡片数量
    getSelectedCount() {
        return this.selectedCards.size;
    }

    // 显示编辑对话框
    showEditDialog(cardId) {
        const card = cardId ? this.cards.get(cardId) : { title: '', prompt: '' };
        if (!card) return;

        const dialog = document.createElement('div');
        dialog.className = 'edit-dialog';
        dialog.innerHTML = `
            <div class="dialog-content">
                <h3>${cardId ? '编辑提示词' : '新建提示词'}</h3>
                <input type="text" id="edit-title" placeholder="标题" value="${card.title || ''}">
                <textarea id="edit-prompt" placeholder="提示词内容" rows="4">${card.prompt || ''}</textarea>
                <div class="dialog-buttons">
                    <button id="save-edit">保存</button>
                    <button id="cancel-edit">取消</button>
                </div>
            </div>
        `;

        document.body.appendChild(dialog);

        // 保存按钮事件
        dialog.querySelector('#save-edit').addEventListener('click', () => {
            const title = dialog.querySelector('#edit-title').value;
            const prompt = dialog.querySelector('#edit-prompt').value;

            if (title && prompt) {
                if (cardId) {
                    this.editCard(cardId, title, prompt);
                } else {
                    this.addCard(title, prompt);
                }
                dialog.remove();
            } else {
                showAlert('标题和提示词内容不能为空');
            }
        });

        // 取消按钮事件
        dialog.querySelector('#cancel-edit').addEventListener('click', () => {
            dialog.remove();
        });
    }

    // 获取选中的提示词
    getSelectedPrompt() {
        return this.selectedCards.size > 0 ? this.getSelectedCards()[0]?.prompt || null : null;
    }

    // 添加此方法来处理编辑按钮点击事件
    setupEventListeners() {
        this.container.addEventListener('click', (e) => {
            const target = e.target;
            
            // 处理编辑按钮点击
            if (target.classList.contains('edit-btn')) {
                e.stopPropagation(); // 阻止事件冒泡，防止触发卡片选择
                const cardElement = target.closest('.prompt-card');
                if (cardElement) {
                    const cardId = cardElement.id;
                    this.showEditDialog(cardId);
                }
            }
        });
    }
}

// 导出卡片为JSON
export function exportCards() {
    const cards = document.querySelectorAll('.prompt-card');
    const cardsData = Array.from(cards).map(card => ({
        title: card.querySelector('h3').textContent,
        prompt: card.querySelector('.card-prompt').innerHTML
    }));

    const blob = new Blob([JSON.stringify(cardsData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'prompt-cards.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

// 导入卡片
export function importCards() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    
    input.onchange = async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        
        try {
            const text = await file.text();
            const cardsData = JSON.parse(text);
            
            if (!Array.isArray(cardsData)) {
                throw new Error('无效的卡片数据格式');
            }
            
            // 获取cardManager实例
            const cardManager = window.cardManager;
            
            // 添加新卡片（追加到现有卡片后面）
            cardsData.forEach(cardData => {
                if (cardData.title && cardData.prompt) {
                    cardManager.addCard(cardData.title, cardData.prompt);
                }
            });

            // 显示成功提示
            const count = cardsData.length;
            showAlert(`成功导入 ${count} 个卡片`);
        } catch (error) {
            showAlert('导入失败：' + error.message);
        }
    };
    
    input.click();
}

// 初始化导入导出按钮
export function initializeCardManagement() {
    const exportButton = document.getElementById('export-cards');
    const importButton = document.getElementById('import-cards');
    const clearButton = document.getElementById('clear-cards');
    const clearConnectionsButton = document.getElementById('clear-connections');
    
    exportButton.addEventListener('click', exportCards);
    importButton.addEventListener('click', importCards);
    
    // 添加清空功能
    clearButton.addEventListener('click', () => {
        showConfirm('确定要删除所有提示词卡片吗？').then((confirmed) => {
            if (confirmed) {
                const cardsContainer = document.querySelector('.prompt-cards');

                // 先将所有卡片添加到回收站
                cardsContainer.querySelectorAll('.prompt-card').forEach(cardElement => {
                    const cardId = cardElement.dataset.cardId;
                    const card = window.cardManager.cards.get(cardId);

                    if (card && window.recycleManager) {
                        // 获取卡片位置信息
                        const rect = cardElement.getBoundingClientRect();
                        const position = {
                            x: parseInt(cardElement.style.left) || rect.left,
                            y: parseInt(cardElement.style.top) || rect.top
                        };

                        // 添加到回收站
                        const cardData = {
                            id: cardId,
                            type: 'prompt',
                            content: `${card.title}\n---\n${card.prompt}`,
                            position: position,
                            connections: [],
                            element: cardElement
                        };
                        window.recycleManager.addCard(cardData);
                    }

                    // 删除连接
                    const ports = cardElement.querySelectorAll('.connection-port');
                    if (window.connectionManager) {
                        ports.forEach(port => {
                            window.connectionManager.removePortConnection(port);
                        });
                    }
                });

                // 然后清空容器和卡片管理器
                cardsContainer.innerHTML = '';
                window.cardManager.cards.clear();
            }
        });
    });

    // 添加清除连线功能
    clearConnectionsButton.addEventListener('click', () => {
        // 清除所有SVG连线
        const connectionsContainer = document.querySelector('.connections-container');
        connectionsContainer.innerHTML = '';
        
        // 清除所有端口的连接状态
        document.querySelectorAll('.connection-port, .text-card-port').forEach(port => {
            port.classList.remove('connected');
            port.classList.remove('connecting');
        });
        
        // 重置所有卡片的连接状态
        window.cardManager.cards.forEach(card => {
            card.connections = new Array(card.placeholders.length).fill(null);
        });

        // 通知连接管理器重置状态
        if (window.connectionManager) {
            window.connectionManager.clearAllConnections();
        }
    });
} 





