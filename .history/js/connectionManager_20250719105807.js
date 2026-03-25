import { showConfirm } from './customDialogs.js';
// 注意：hierarchicalIdManager 通过全局变量访问，避免循环导入

export class ConnectionManager {
    constructor() {
        this.connections = new Map(); // 存储所有连接
        this.portConnections = new Map(); // 存储端口的连接状态
        this.chainConnections = new Map(); // 存储链式连接的状态
        this.svgContainer = document.querySelector('.connections-container');
        this.currentConnection = null; // 当前正在创建的连接
        this.startPort = null; // 开始连接的端口
        this.groupContainers = new Map(); // Map<headCardId, { containerElement: HTMLElement, childCardIds: Set<string> }>
        this.isEditingTextCard = false; // 新增：标记是否有卡片正在编辑
        
        this.setupEventListeners();
        this.setupScrollListeners();
    }

    // 设置事件监听
    setupEventListeners() {
        // 监听所有端口的鼠标按下事件
        document.addEventListener('mousedown', (e) => {
            const port = e.target.closest('.connection-port, .text-card-port, .text-card-chain-port');
            if (!port) return;

            // 检查是否是从插座开始拖拽
            if (port.classList.contains('text-card-port')) {
                // 如果是插座，找到下方的卡片并选择它
                const card = port.closest('.paragraph-card');
                if (card) {
                    // 获取卡片的坐标
                    const cardRect = card.getBoundingClientRect();
                    // 触发卡片的拖动逻辑，并传入相对坐标
                    card.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, clientX: e.clientX, clientY: e.clientY}));
                }
                return;
            }

            this.startConnection(port, e);
        });

        // 监听鼠标移动
        document.addEventListener('mousemove', (e) => {
            if (this.currentConnection) {
                this.updateTempConnection(e);
            }
        });

        // 监听鼠标松开
        document.addEventListener('mouseup', (e) => {
            if (!this.currentConnection) return;

            const endPort = e.target.closest('.connection-port, .text-card-port, .text-card-chain-port');
            if (endPort && this.canConnect(this.startPort, endPort)) {
                this.completeConnection(endPort);
            } else {
                this.cancelConnection();
            }
        });

        // 添加全局双击事件监听器，防止意外的双击事件影响连线显示
        document.addEventListener('dblclick', (e) => {
            // 如果双击的是组合卡片容器，防止意外影响编辑模式
            const groupContainer = e.target.closest('.card-group-container');
            if (groupContainer && e.target === groupContainer) {
                console.log('[ConnectionManager] Preventing double-click on group container from affecting editing mode');
                e.stopPropagation();
                e.preventDefault();
                return;
            }
        });
    }

    // 设置滚动监听
    setupScrollListeners() {
        // 监听提示词卡片区域的滚动
        const promptCards = document.querySelector('.prompt-cards');
        promptCards.addEventListener('scroll', () => {
            requestAnimationFrame(() => this.updateConnections());
        });

        // 监听段落卡片区域的滚动
        const paragraphContainer = document.querySelector('.paragraph-container');
        paragraphContainer.addEventListener('scroll', () => {
            requestAnimationFrame(() => this.updateConnections());
        });

        // 监听整个页面的滚动
        window.addEventListener('scroll', () => {
            requestAnimationFrame(() => this.updateConnections());
        });

        // 使用 MutationObserver 监听卡片内容变化
        const observer = new MutationObserver(() => {
            requestAnimationFrame(() => this.updateConnections());
        });

        // 监听卡片大小变化（手动调整大小和收起/展开）
        const resizeObserver = new ResizeObserver((entries) => {
            for (const entry of entries) {
                const card = entry.target;
                if (card.classList.contains('paragraph-card')) {
                    const { width, height } = entry.contentRect;
                    console.log(`[ConnectionManager] ResizeObserver triggered for card ${card.dataset.cardId}`);
                    console.log(`[ConnectionManager] New size: ${width}x${height}, collapsed: ${card.classList.contains('collapsed')}`);
                    console.log(`[ConnectionManager] Offset size: ${card.offsetWidth}x${card.offsetHeight}`);

                    // 延迟更新，避免频繁触发
                    clearTimeout(card._resizeTimeout);
                    card._resizeTimeout = setTimeout(() => {
                        console.log(`[ConnectionManager] ResizeObserver timeout triggered for card ${card.dataset.cardId}`);
                        this.alignChainedTextCards(card);
                    }, 300); // 等待CSS过渡完成
                }
            }
        });

        // 监听段落容器的变化
        observer.observe(paragraphContainer, {
            childList: true,
            subtree: true,
            characterData: true,
            attributes: true,
            attributeFilter: ['style']
        });

        // 开始监听现有的卡片大小变化
        document.querySelectorAll('.paragraph-card').forEach(card => {
            resizeObserver.observe(card);
        });

        // 监听新添加的卡片
        const cardObserver = new MutationObserver((mutations) => {
            mutations.forEach(mutation => {
                mutation.addedNodes.forEach(node => {
                    if (node.nodeType === Node.ELEMENT_NODE) {
                        if (node.classList && node.classList.contains('paragraph-card')) {
                            resizeObserver.observe(node);
                        }
                        // 也检查子元素
                        const cards = node.querySelectorAll && node.querySelectorAll('.paragraph-card');
                        if (cards) {
                            cards.forEach(card => resizeObserver.observe(card));
                        }
                    }
                });
            });
        });

        cardObserver.observe(document.body, {
            childList: true,
            subtree: true
        });
    }

    // 检查端口是否已经连接
    isPortConnected(port) {
        // 对于 Prompt 卡片的黄色插头（输入端口），允许多个连接
        if (port.classList.contains('connection-port')) {
            // 不检查端口是否已连接，返回 false 允许多个连接
            return false;
        }
        
        // 对于文本卡片的蓝色插座，允许连接多个提示词卡片
        if (port.classList.contains('text-card-port')) {
            // 获取当前端口的连接ID
            const portId = port.dataset.cardId;
            
            // 检查是否有链式连接（紫色插头到蓝色插座）
            const chainConnectionId = this.portConnections.get(`${portId}_chain`);
            
            // 检查是否有提示词连接
            const promptConnections = this.portConnections.get(`${portId}_prompt`);
            const hasPromptConnection = promptConnections && 
                (Array.isArray(promptConnections) ? promptConnections.length > 0 : true);
            
            // 如果当前尝试建立的是链式连接（来自紫色插头）
            if (this.startPort?.classList.contains('text-card-chain-port')) {
                // 如果已经有链式连接或提示词连接，则不允许再连接
                return chainConnectionId !== undefined || hasPromptConnection;
            }
            
            // 如果当前尝试建立的是提示词连接
            if (this.startPort?.classList.contains('connection-port')) {
                // 如果已经有链式连接，则不允许再连接提示词插头
                return chainConnectionId !== undefined;
            }
            
            return false;
        }
        
        // 对于紫色插头，只检查它自己的连接状态
        if (port.classList.contains('text-card-chain-port')) {
            return this.portConnections.has(port.dataset.cardId);
        }
        
        return false;
    }

    // 添加端口连接
    addPortConnection(port1, port2, connectionId) {
        const port1Id = port1.dataset.portId || port1.dataset.cardId;
        const port2Id = port2.dataset.portId || port2.dataset.cardId;
        
        // 处理连接到文本卡片插座的情况
        if (port2.classList.contains('text-card-port')) {
            if (port1.classList.contains('text-card-chain-port')) {
                // 链式连接：一对一
                this.portConnections.set(`${port2Id}_chain`, connectionId);
            } else if (port1.classList.contains('connection-port')) {
                // Prompt连接：一对多
                // 获取现有的连接数组，如果不存在则创建
                let promptConnections = this.portConnections.get(`${port2Id}_prompt`);
                if (!promptConnections) {
                    promptConnections = [];
                } else if (!Array.isArray(promptConnections)) {
                    // 如果存在但不是数组（兼容旧版本），转为数组
                    promptConnections = [promptConnections];
                }
                
                // 记录连接ID和时间戳，用于排序
                promptConnections.push({
                    id: connectionId,
                    timestamp: Date.now()
                });
                
                // 更新连接映射
                this.portConnections.set(`${port2Id}_prompt`, promptConnections);
            }
        } else {
            this.portConnections.set(port2Id, connectionId);
        }
        
        // 对于 Prompt 卡片的端口，使用数组存储多个连接
        if (port1.classList.contains('connection-port')) {
            // 获取当前存储的连接 ID 数组，如果不存在则创建新数组
            let connections = this.portConnections.get(port1Id) || [];
            if (!Array.isArray(connections)) {
                connections = [connections];
            }
            // 添加新连接
            connections.push(connectionId);
            // 更新端口连接映射
            this.portConnections.set(port1Id, connections);
        } else {
            // 对于其他端口保持原有逻辑
            this.portConnections.set(port1Id, connectionId);
        }
        
        // 记录连接时间戳，用于排序生成的卡片
        this.connections.get(connectionId).timestamp = Date.now();
    }

    // 移除卡片的所有连接
    removeCardConnections(cardId) {
        // 找到所有与该卡片相关的端口
        const ports = document.querySelectorAll(`[data-port-id^="${cardId}_port_"]`);
        ports.forEach(port => {
            this.removePortConnection(port);
        });
    }

    // 移除端口连接
    removePortConnection(port) {
        const portIdAttr = port.dataset.portId || port.dataset.cardId;
        console.log(`[RemovePortConn] Removing connections for port: ${portIdAttr}`, port);

        let connectionIdsToRemove = [];

        // 从 this.connections 收集所有与此端口相关的连接ID
        // 这样比依赖 this.portConnections 更可靠，因为 this.connections 是活动连接的真实来源
        for (const [connId, connDetails] of this.connections.entries()) {
            if (connDetails.startPort === port || connDetails.endPort === port) {
                connectionIdsToRemove.push(connId);
                
                // 添加此行：记录每个将被移除的连接
                if (typeof window.logConnectionOperation === 'function') {
                    const startCard = connDetails.startPort.closest('.paragraph-card, .prompt-card');
                    const endCard = connDetails.endPort.closest('.paragraph-card, .prompt-card');
                    window.logConnectionOperation('disconnect', startCard, endCard, connId);
                }
            }
        }
        
        console.log(`[RemovePortConn] Found connection IDs to remove for port ${portIdAttr}:`, connectionIdsToRemove);

        connectionIdsToRemove.forEach(connectionId => {
            const connection = this.connections.get(connectionId); 
            if (connection) {
                // 1. 视觉移除连接线
                if (connection.line && typeof connection.line.remove === 'function') {
                    connection.line.remove();
                    console.log(`[RemovePortConn] Visually removed line for connection ${connectionId}`);
                }

                // 2. 从主连接映射中移除
                this.connections.delete(connectionId);
                console.log(`[RemovePortConn] Removed connection ${connectionId} from this.connections`);

                // 3. 全面状态清理 (chainConnections, portConnections, CSS, SVG)
                // 这将处理连接两端端口的状态清理。
                this.cleanupStatesAfterConnectionRemoval(connection.startPort, connection.endPort, connectionId);
                console.log(`[RemovePortConn] Called cleanupStatesAfterConnectionRemoval for ${connectionId}`);

                // 4. 评估邻居卡片的组容器
                // 'port' 是被删除卡片的端口。
                // 连接中的另一个端口属于邻居卡片。
                const neighborPort = connection.startPort === port ? connection.endPort : connection.startPort;
                if (neighborPort) {
                    const neighborCardElement = neighborPort.closest('.paragraph-card');
                    // 确保它确实是一个邻居卡片，而不是被删除卡片本身（以防万一）
                    const deletedCardElement = port.closest('.paragraph-card');
                    if (neighborCardElement && neighborCardElement !== deletedCardElement) {
                        console.log(`[RemovePortConn] Triggering group eval for neighbor ${neighborCardElement.dataset.cardId} after removing conn ${connectionId}`);
                        this.evaluateAndRefreshGroupForCard(neighborCardElement);
                    } else if (neighborCardElement === deletedCardElement) {
                        console.log(`[RemovePortConn] Neighbor card is same as deleted card for conn ${connectionId}, skipping group eval for it.`);
                    }
                }
            } else {
                console.warn(`[RemovePortConn] Connection ${connectionId} was expected but not found in this.connections during iteration.`);
            }
        });

        // 如果有任何非链式连接被移除，或者组评估没有触发 updateConnections，
        // 那么执行一次 updateConnections 可能是必要的，以确保所有剩余的连接线都正确绘制。
        // requestAnimationFrame(() => this.updateConnections()); // 可以考虑延迟执行
        console.log(`[RemovePortConn] Finished processing for port ${portIdAttr}. Requesting updateConnections.`);
        requestAnimationFrame(() => {
            console.log(`[RemovePortConn] Executing updateConnections after port ${portIdAttr} processing.`);
            this.updateConnections();
        });
    }

    // 新增：移除单条连接线的方法
    removeSingleConnection(connectionId) {
        console.log(`[RemoveConn] Attempting to remove connection: ${connectionId}`);
        const connection = this.connections.get(connectionId);

        if (!connection) {
            console.warn(`[RemoveConn] Connection ${connectionId} not found in this.connections.`);
            return;
        }
        console.log(`[RemoveConn] Found connection object:`, connection);
        console.log(`[RemoveConn] Line element to remove:`, connection.line);

        const startCardElement = connection.startPort.closest('.paragraph-card');
        const endCardElement = connection.endPort.closest('.paragraph-card');

        // 1. 视觉移除
        if (connection.line && typeof connection.line.remove === 'function') {
            connection.line.remove();
            console.log(`[RemoveConn] Called line.remove() for ${connectionId}.`);
            // 额外检查一下是否还在DOM中
            if (connection.line.parentNode) {
                console.warn(`[RemoveConn] Line for ${connectionId} still in DOM after remove. Parent:`, connection.line.parentNode);
            } else {
                console.log(`[RemoveConn] Line for ${connectionId} successfully removed from DOM.`);
            }
        } else {
            console.warn(`[RemoveConn] connection.line is invalid or has no remove method for ${connectionId}:`, connection.line);
        }

        // 2. 状态清理 (核心部分)
        // 从 this.connections 中移除
        this.connections.delete(connectionId);
        console.log(`[RemoveConn] Deleted ${connectionId} from this.connections. Current size:`, this.connections.size);
        
        // 清理 portConnections, chainConnections, 和端口的CSS类
        // 这是上一轮我们讨论的 cleanupPortAndChainStatesForConnection 的具体实现
        this.cleanupStatesAfterConnectionRemoval(connection.startPort, connection.endPort, connectionId);
        
        // 3. 评估和刷新组容器
        console.log(`[RemoveConn] Evaluating groups for cards:`, startCardElement?.dataset.cardId, endCardElement?.dataset.cardId);
        if (startCardElement) {
            this.evaluateAndRefreshGroupForCard(startCardElement);
        }
        if (endCardElement && endCardElement !== startCardElement) {
            this.evaluateAndRefreshGroupForCard(endCardElement);
        }
        
        // 4. 更新所有（剩余的）连接线图形 - 这一步可能不再需要，因为我们只删除了一条
        // 但如果有其他副作用，或者为了保险起见，可以保留
        // this.updateConnections(); 
        // 或者如果SVG渲染有问题，可以尝试强制重绘SVG容器，但通常不需要
        // 记录断开连接操作
        if (typeof window.logConnectionOperation === 'function') {
            const startCard = connection.startPort.closest('.paragraph-card, .prompt-card');
            const endCard = connection.endPort.closest('.paragraph-card, .prompt-card');
            window.logConnectionOperation('disconnect', startCard, endCard, connectionId);
        }
        console.log(`[RemoveConn] Finished removeSingleConnection for ${connectionId}`);
    }

    // 替换/实现 cleanupPortAndChainStatesForConnection
    cleanupStatesAfterConnectionRemoval(startPortOfRemovedConn, endPortOfRemovedConn, removedConnectionId) {
        console.log(`[CleanupStates] Cleaning states for connection between`, startPortOfRemovedConn, `and`, endPortOfRemovedConn, `ID: ${removedConnectionId}`);
        const startCard = startPortOfRemovedConn.closest('.paragraph-card');
        const endCard = endPortOfRemovedConn.closest('.paragraph-card');
        const startCardId = startCard?.dataset.cardId;
        const endCardId = endCard?.dataset.cardId; // Kept for logging, but direct use in condition is tricky

        // a. 清理 chainConnections
        if (this.chainConnections && typeof this.chainConnections.delete === 'function') {
            // If startPortOfRemovedConn was part of a chain connection (it's an output plug),
            // it means startCardId was a key in chainConnections. We should remove this entry.
            // The value check (=== endCardId) can be problematic if endCardId is unreliable (e.g. card already removed from DOM).
            // An output chain port can only have one connection.
            if (startCardId && startPortOfRemovedConn.classList.contains('text-card-chain-port')) {
                if (this.chainConnections.has(startCardId)) {
                    const currentTargetId = this.chainConnections.get(startCardId);
                    console.log(`[CleanupStates] Removing chain from ${startCardId} (was to ${currentTargetId}). Expected endCardId: ${endCardId}`);
                    this.chainConnections.delete(startCardId);
                } else {
                    console.log(`[CleanupStates] No chain connection found originating from ${startCardId} to remove.`);
                }
            }
            // The "reverse chain" cleanup below is likely not needed if chainConnections is strictly from->to
            // and might be incorrect. Removing it for clarity unless a bidirectional map is intended.
            /*
            if (endCardId && this.chainConnections.get(endCardId) === startCardId) { 
                 this.chainConnections.delete(endCardId);
                 console.log(`[CleanupStates] Removed reverse chain reference if any: ${endCardId} -> ${startCardId}`);
            }
            */
        }


        // b. 清理 portConnections 和端口状态
        this._clearPortState(startPortOfRemovedConn, removedConnectionId, endPortOfRemovedConn);
        this._clearPortState(endPortOfRemovedConn, removedConnectionId, startPortOfRemovedConn);
    }

    // 辅助方法，用于清理单个端口与特定连接ID相关的状态
    _clearPortState(portElement, connectionIdToRemove, peerPortElementOfThisConnection) {
        if (!portElement || !portElement.dataset) return;
        const portDebugId = portElement.dataset.cardId || portElement.dataset.portId;
        console.log(`[ClearPort] Clearing port state for: ${portDebugId}`, portElement, `regarding connId: ${connectionIdToRemove}`, 'Peer port:', peerPortElementOfThisConnection);

        const portCardId = portElement.dataset.cardId; // 通常是卡片ID，用于蓝色插座key或紫色/黄色插头的自身ID

        // --- 1. 精确清理 this.portConnections ---
        let determinedRemovedConnectionType = null;

        if (portElement.classList.contains('text-card-port')) { // 当前端口是蓝色插座
            if (peerPortElementOfThisConnection && peerPortElementOfThisConnection.classList) {
                if (peerPortElementOfThisConnection.classList.contains('text-card-chain-port')) {
                    determinedRemovedConnectionType = 'chain';
                } else if (peerPortElementOfThisConnection.classList.contains('connection-port')) {
                    determinedRemovedConnectionType = 'prompt';
                }
            } else {
                console.warn(`[ClearPort] Invalid peerPortElementOfThisConnection for blue socket ${portDebugId}`, peerPortElementOfThisConnection);
            }

            const chainKey = `${portCardId}_chain`;
            const promptKey = `${portCardId}_prompt`;

            if (determinedRemovedConnectionType === 'chain') {
                if (this.portConnections.get(chainKey) === connectionIdToRemove) {
                    this.portConnections.delete(chainKey);
                    console.log(`[ClearPort] Deleted ${connectionIdToRemove} from portConnections (chain) for ${portCardId}`);
                } else {
                    console.warn(`[ClearPort] Mismatch or already removed (chain): ${chainKey} was not ${connectionIdToRemove}. Current: ${this.portConnections.get(chainKey)}`);
                }
            } else if (determinedRemovedConnectionType === 'prompt') {
                let promptConnections = this.portConnections.get(promptKey);
                if (Array.isArray(promptConnections)) {
                    const initialLength = promptConnections.length;
                    promptConnections = promptConnections.filter(c => (typeof c === 'object' ? c.id : c) !== connectionIdToRemove);
                    if (promptConnections.length < initialLength) {
                         console.log(`[ClearPort] Removed ${connectionIdToRemove} from promptConnections array for ${portCardId}. New length: ${promptConnections.length}`);
                    }
                    if (promptConnections.length === 0) {
                        this.portConnections.delete(promptKey);
                        console.log(`[ClearPort] Deleted empty promptConnections array for ${portCardId}`);
                    } else if (promptConnections.length < initialLength) {
                        this.portConnections.set(promptKey, promptConnections); // Update the map with the modified array
                    }
                } else if (promptConnections === connectionIdToRemove) { // Should ideally be an array
                    this.portConnections.delete(promptKey);
                    console.log(`[ClearPort] Deleted ${connectionIdToRemove} (scalar) from portConnections (prompt) for ${portCardId}`);
                } else if (promptConnections !== undefined) {
                     console.warn(`[ClearPort] Mismatch or already removed (prompt): ${promptKey} was not ${connectionIdToRemove} (and not an array containing it). Current:`, promptConnections);
                }
            } else {
                console.warn(`[ClearPort] Could not determine connection type for blue socket ${portDebugId} (peer: ${peerPortElementOfThisConnection?.dataset.cardId}), or peer was invalid. Skipping targeted portConnections clear for this rule.`);
            }
        } else { // 紫色插头或黄色插头
            const genericPortIdAttr = portElement.dataset.portId || portCardId; // Use portCardId as fallback
            const storedConn = this.portConnections.get(genericPortIdAttr);
            if (Array.isArray(storedConn)) { // 黄色插头
                const initialLength = storedConn.length;
                const newStoredConn = storedConn.filter(c => (typeof c === 'object' ? c.id : c) !== connectionIdToRemove);
                 if (newStoredConn.length < initialLength) {
                    console.log(`[ClearPort] Removed ${connectionIdToRemove} from portConnections array for ${genericPortIdAttr}. New length: ${newStoredConn.length}`);
                }
                if (newStoredConn.length === 0) {
                    this.portConnections.delete(genericPortIdAttr);
                } else if (newStoredConn.length < initialLength) {
                    this.portConnections.set(genericPortIdAttr, newStoredConn); // Update the map
                }
            } else if (storedConn === connectionIdToRemove) { // 紫色插头
                this.portConnections.delete(genericPortIdAttr);
                console.log(`[ClearPort] Deleted ${connectionIdToRemove} from portConnections for ${genericPortIdAttr}`);
            } else if (storedConn !== undefined) {
                 console.warn(`[ClearPort] Mismatch or already removed (generic): ${genericPortIdAttr} was not ${connectionIdToRemove}. Current: ${storedConn}`);
            }
        }

        // --- 2. 确定端口是否还有任何连接 (基于更新后的 this.connections) ---
        let hasAnyRemainingConnection = false;
        let hasRemainingChainConnectionToSocket = false; // Specifically for blue sockets
        // this.connections already has 'connectionIdToRemove' deleted at this point.
        for (const conn of this.connections.values()) {
            if (conn.startPort === portElement || conn.endPort === portElement) {
                hasAnyRemainingConnection = true;
                if (portElement.classList.contains('text-card-port') && conn.endPort === portElement && conn.startPort.classList.contains('text-card-chain-port')) {
                    hasRemainingChainConnectionToSocket = true;
                }
                // For blue sockets, also check if it has any remaining prompt connections
                if (portElement.classList.contains('text-card-port') && conn.endPort === portElement && conn.startPort.classList.contains('connection-port')) {
                    // This loop is just for general 'hasAnyRemainingConnection', specific prompt check is harder here
                }
            }
        }
         // More accurate check for blue socket's remaining connections based on portConnections
        if (portElement.classList.contains('text-card-port')) {
            const portId = portElement.dataset.cardId;
            if (this.portConnections.has(`${portId}_chain`) || (this.portConnections.has(`${portId}_prompt`) && this.portConnections.get(`${portId}_prompt`).length > 0) ) {
                hasAnyRemainingConnection = true;
            }
            if (this.portConnections.has(`${portId}_chain`)) {
                hasRemainingChainConnectionToSocket = true;
            }
        }


        console.log(`[ClearPort] Status for ${portDebugId}: hasAnyRemainingConnection=${hasAnyRemainingConnection}, hasRemainingChainConnectionToSocket=${hasRemainingChainConnectionToSocket}`);

        // --- 3. 更新CSS类和SVG (如果完全没有连接了，则进行彻底重置) ---
        if (!hasAnyRemainingConnection) {
            portElement.classList.remove('connected', 'prompt-connected', 'chain-connected');
            console.log(`[ClearPort] Port ${portDebugId} has NO remaining connections. Removed all connection-related classes.`);
            // 重置SVG (模仿 clearAllConnections)
            if (portElement.classList.contains('text-card-port')) {
                const path = portElement.querySelector('svg > path:first-child'); // Target the main path
                if (path) path.setAttribute('d', 'M 512 256 C 512 114.615112 397.384888 0 256 0 C 114.615105 0 0 114.615112 0 256 C 0 397.384888 114.615105 512 256 512 C 397.384888 512 512 397.384888 512 256 Z M 40 256 C 40 136.706482 136.706497 40 256 40 C 375.293518 40 472 136.706482 472 256 C 472 375.293518 375.293518 472 256 472 C 136.706497 472 40 375.293518 40 256 Z M 255.27803 429.907074 C 159.728485 429.907074 82 352.171173 82 256.629089 C 82 161.086945 159.732193 83.354767 255.27803 83.354767 C 350.816406 83.354767 428.552307 161.086945 428.552307 256.629089 C 428.552307 352.174866 350.816406 429.907074 255.27803 429.907074 Z M 181.997467 230.213196 C 167.426392 230.213196 155.581589 242.061707 155.581589 256.629089 C 155.581589 271.196442 167.426392 283.044922 181.997467 283.044922 C 196.564819 283.044922 208.41333 271.196442 208.41333 256.629089 C 208.41333 242.061707 196.564819 230.213196 181.997467 230.213196 Z M 330.441895 230.213196 C 315.870789 230.213196 304.022308 242.061707 304.022308 256.629089 C 304.022308 271.196442 315.870789 283.044922 330.441895 283.044922 C 345.005524 283.044922 356.857788 271.196442 356.857788 256.629089 C 356.857788 242.061707 345.005524 230.213196 330.441895 230.213196 Z');
                const path2 = portElement.querySelector('svg > path:nth-child(2)'); // The second path for the 'connected' state icon
                if (path2) path2.remove();
                // Reset transform if any
                 const svgElement = portElement.querySelector('svg');
                 if (svgElement) svgElement.style.transform = 'none';

            } else if (portElement.classList.contains('text-card-chain-port') || portElement.classList.contains('connection-port')) {
                const path = portElement.querySelector('svg > path');
                if (path) path.setAttribute('d', 'M 285.289001 471.220001 L 285.289001 512 L 226.710999 512 L 226.710999 471.220001 L 208.067993 471.220001 C 193.807007 471.220001 182.238998 459.653015 182.238998 445.391998 L 182.238998 369.692993 C 134.914001 348.251007 101.968002 300.639008 101.968002 245.307007 L 101.968002 188.338013 L 101.969002 188.338013 L 101.969002 121.496002 L 158.378006 121.496002 L 158.378006 13.533997 C 158.378006 6.059998 164.431 0 171.904999 0 L 193.526993 0 C 201.001007 0 207.054001 6.059998 207.052994 13.533997 L 207.052994 121.496002 L 304.945007 121.496002 L 304.945007 13.533997 C 304.945007 6.059998 311.005005 0 318.471985 0 L 340.10199 0 C 347.569 0 353.622009 6.059998 353.622009 13.533997 L 353.622009 121.496002 L 410.032013 121.496002 L 410.032013 203.458008 L 410.031006 203.458008 L 410.031006 245.307007 C 410.031006 300.639008 377.09201 348.252014 329.76001 369.692993 L 329.76001 445.391998 C 329.76001 459.653015 318.199005 471.220001 303.931 471.220001 L 285.289001 471.220001 Z');
            }
            console.log(`[ClearPort] SVG for ${portDebugId} reset.`);
        } else { // 端口仍有其他连接
            portElement.classList.add('connected'); // 确保 'connected' 还在

            if (portElement.classList.contains('text-card-port')) {
                const portId = portElement.dataset.cardId;
                const hasChain = this.portConnections.has(`${portId}_chain`);
                const promptConns = this.portConnections.get(`${portId}_prompt`);
                const hasPrompt = promptConns && promptConns.length > 0;

                if (hasChain) {
                    portElement.classList.add('chain-connected');
                } else {
                    portElement.classList.remove('chain-connected');
                }
                if (hasPrompt) {
                    portElement.classList.add('prompt-connected');
                } else {
                    portElement.classList.remove('prompt-connected');
                }
                 // If only prompt connections remain, ensure SVG is not transformed like for chain.
                if (!hasChain && hasPrompt) {
                    const svgElement = portElement.querySelector('svg');
                    if (svgElement) svgElement.style.transform = 'none'; // Reset transform if it was chain-connected
                }

            }
            console.log(`[ClearPort] Port ${portDebugId} still has other connections. CSS classes partially updated.`);
        }
        console.log(`[ClearPort] Final classes on port ${portDebugId}:`, portElement.classList.toString(), "portConnections state:", this.portConnections);
    }

    evaluateAndRefreshGroupForCard(cardElement) {
        if (!cardElement || !cardElement.dataset || !cardElement.dataset.cardId) return;
        
        const cardId = cardElement.dataset.cardId;
        console.log(`[GroupEval] Evaluating group status for card: ${cardId}`);

        // 1. 找到这个卡片可能属于的链的头部
        //    (即使这个卡片是中间或尾部，我们也需要找到它所在链的实际头部)
        let potentialHeadId = cardId;
        let iterations = 0;
        const maxIter = 100;
        const visitedToFindHead = new Set();

        while(iterations < maxIter) {
            iterations++;
            let foundEarlier = false;
            for (const [prevId, nextId] of this.chainConnections.entries()) {
                if (nextId === potentialHeadId && !visitedToFindHead.has(prevId)) {
                    potentialHeadId = prevId;
                    foundEarlier = true;
                    visitedToFindHead.add(potentialHeadId);
                    break;
                }
            }
            if (!foundEarlier) break;
        }
        console.log(`[GroupEval] Potential head for card ${cardId} is ${potentialHeadId}`);
        
        const headElementOfThisChain = document.querySelector(`[data-card-id="${potentialHeadId}"]`);
        
        if (!headElementOfThisChain) {
            console.warn(`[GroupEval] Head element ${potentialHeadId} not found in DOM. Removing any associated group.`);
            const oldContainerData = this.groupContainers.get(potentialHeadId);
            if (oldContainerData) {
                oldContainerData.containerElement.remove();
                this.groupContainers.delete(potentialHeadId);
            }
            return;
        }

        // 2. 从这个确定的头部重新构建链
        const currentFullChain = this.getFullChainFrom(headElementOfThisChain);
        console.log(`[GroupEval] Re-evaluated chain from ${potentialHeadId}:`, currentFullChain.map(c => c.dataset.cardId));

        // 3. 根据新链的情况更新或移除容器
        const oldContainerData = this.groupContainers.get(potentialHeadId); // 检查旧容器是否以此头部ID为键

        if (currentFullChain.length > 1) {
            // 链仍然有效 (或形成新链)
            if (oldContainerData && headElementOfThisChain.dataset.cardId !== potentialHeadId) {
                // 如果链的头部变了，移除旧容器 (因为它与旧头部ID关联)
                console.log(`[GroupEval] Head of chain changed from ${potentialHeadId} to ${headElementOfThisChain.dataset.cardId}. Removing old container.`);
                oldContainerData.containerElement.remove();
                this.groupContainers.delete(potentialHeadId);
            }
            // 创建或更新容器 (使用新的/当前头部和新的链成员)
            this.createOrUpdateGroupContainer(headElementOfThisChain, currentFullChain);
        } else {
            // 链解体或只剩一个卡片，移除与此潜在头部相关的容器
            if (oldContainerData) {
                console.log(`[GroupEval] Chain from ${potentialHeadId} dissolved or too short. Removing container.`);
                oldContainerData.containerElement.remove();
                this.groupContainers.delete(potentialHeadId);
            } else {
                console.log(`[GroupEval] Chain from ${potentialHeadId} dissolved, no existing container to remove.`);
            }
        }
    }

    // 新增：辅助方法，用于在删除连接后更新端口状态
    updatePortStateAfterRemoval(port, removedConnectionId) {
        if (!port) return; // Guard clause if a port is somehow undefined

        const portId = port.dataset.portId || port.dataset.cardId;
        let portStillHasConnections = false;

        if (port.classList.contains('text-card-port')) { 
            const portCardId = port.dataset.cardId;
            const chainKey = `${portCardId}_chain`;
            if (this.portConnections.get(chainKey) === removedConnectionId) {
                this.portConnections.delete(chainKey);
            }
            if (this.portConnections.has(chainKey)) portStillHasConnections = true;
            else port.classList.remove('chain-connected');


            const promptKey = `${portCardId}_prompt`;
            let promptConnections = this.portConnections.get(promptKey);
            if (Array.isArray(promptConnections)) {
                promptConnections = promptConnections.filter(conn => (typeof conn === 'object' ? conn.id : conn) !== removedConnectionId);
                if (promptConnections.length > 0) {
                    this.portConnections.set(promptKey, promptConnections);
                    portStillHasConnections = true;
                } else {
                    this.portConnections.delete(promptKey);
                    port.classList.remove('prompt-connected');
                }
            } else if (promptConnections === removedConnectionId) { 
                this.portConnections.delete(promptKey);
                port.classList.remove('prompt-connected');
            }
            
            if (this.portConnections.has(promptKey) && this.portConnections.get(promptKey).length > 0) portStillHasConnections = true;


            if (!this.portConnections.has(chainKey) && (!this.portConnections.has(promptKey) || this.portConnections.get(promptKey).length === 0)) {
                 const svg = port.querySelector('svg');
                if (svg) {
                    svg.style.transform = 'none'; 
                }
            }

        } else if (port.classList.contains('connection-port')) { 
            let connections = this.portConnections.get(portId);
            if (Array.isArray(connections)) {
                connections = connections.filter(id => id !== removedConnectionId);
                if (connections.length > 0) {
                    this.portConnections.set(portId, connections);
                    portStillHasConnections = true;
                } else {
                    this.portConnections.delete(portId);
                }
            } else if (connections === removedConnectionId) { 
                this.portConnections.delete(portId);
            }
            if (this.portConnections.has(portId) && this.portConnections.get(portId).length > 0) portStillHasConnections = true;

        } else { 
            if (this.portConnections.get(portId) === removedConnectionId) {
                this.portConnections.delete(portId);
            }
            if(this.portConnections.has(portId)) portStillHasConnections = true;
        }

        if (!portStillHasConnections) {
            port.classList.remove('connected');
        } else {
            port.classList.add('connected'); // Ensure it stays connected if other connections exist
        }
    }

    // 开始创建连接
    startConnection(port, event) {
        // 如果端口已经连接，先移除旧连接
        if (this.isPortConnected(port)) {
            this.removePortConnection(port);
        }

        this.startPort = port;
        port.classList.add('connecting');

        // 添加防止选择的类
        document.body.classList.add('connecting-mode');

        // 创建临时连接线
        const line = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        line.classList.add('connection-line', 'temp');
        this.svgContainer.appendChild(line);
        this.currentConnection = line;

        // 更新连接线位置
        this.updateTempConnection(event);
    }

    // 更新临时连接线
    updateTempConnection(event) {
        if (!this.currentConnection || !this.startPort) return; // 确保 this.startPort 存在

        const startRect = this.startPort.getBoundingClientRect();
        const startX = startRect.left + startRect.width / 2;
        const startY = startRect.top + startRect.height / 2;
        const endX = event.clientX;
        const endY = event.clientY;
        
        // 调用修改后的 createCurvePath，传入 this.startPort
        const path = this.createCurvePath(startX, startY, endX, endY, this.startPort);
        this.currentConnection.setAttribute('d', path);
    }

    // 完成连接
    completeConnection(endPort) {
        if (!this.startPort || !endPort) {
            this.cancelConnection();
            return;
        }
        
        // 完成临时连接
        this.currentConnection.remove();
        this.currentConnection = null;
        
        // 如果可以连接，创建正式连接
        if (this.canConnect(this.startPort, endPort)) {
            // 创建连接
            this.createConnection(this.startPort, endPort);
        }
        
        // 重置连接状态
        this.startPort.classList.remove('connecting');
        this.startPort = null;
        
        // 移除防止选择的类
        document.body.classList.remove('connecting-mode');
    }

    // 取消连接
    cancelConnection() {
        if (this.currentConnection) {
            this.currentConnection.remove();
            this.currentConnection = null;
        }
        
        if (this.startPort) {
            this.startPort.classList.remove('connecting');
            
            // 如果是提示词卡片的端口或文本卡片的链式端口，需要恢复原始的插头形状
            if (this.startPort.classList.contains('connection-port') || 
                this.startPort.classList.contains('text-card-chain-port')) {
                const path = this.startPort.querySelector('path');
                path.setAttribute('d', 'M 285.289001 471.220001 L 285.289001 512 L 226.710999 512 L 226.710999 471.220001 L 208.067993 471.220001 C 193.807007 471.220001 182.238998 459.653015 182.238998 445.391998 L 182.238998 369.692993 C 134.914001 348.251007 101.968002 300.639008 101.968002 245.307007 L 101.968002 188.338013 L 101.969002 188.338013 L 101.969002 121.496002 L 158.378006 121.496002 L 158.378006 13.533997 C 158.378006 6.059998 164.431 0 171.904999 0 L 193.526993 0 C 201.001007 0 207.054001 6.059998 207.052994 13.533997 L 207.052994 121.496002 L 304.945007 121.496002 L 304.945007 13.533997 C 304.945007 6.059998 311.005005 0 318.471985 0 L 340.10199 0 C 347.569 0 353.622009 6.059998 353.622009 13.533997 L 353.622009 121.496002 L 410.032013 121.496002 L 410.032013 203.458008 L 410.031006 203.458008 L 410.031006 245.307007 C 410.031006 300.639008 377.09201 348.252014 329.76001 369.692993 L 329.76001 445.391998 C 329.76001 459.653015 318.199005 471.220001 303.931 471.220001 L 285.289001 471.220001 Z');
            }
            
            this.startPort = null;
        }
        
        document.body.classList.remove('connecting-mode');
    }

    // 检查是否可以连接
    canConnect(startPort, endPort) {
        if (!startPort || !endPort || startPort === endPort) return false;

        // 如果目标端口已经连接，不允许连接
        if (this.isPortConnected(endPort)) return false;

        // 检查是否是文本卡片之间的链接
        const isChainConnection = startPort.classList.contains('text-card-chain-port') || 
                                endPort.classList.contains('text-card-chain-port');
        
        if (isChainConnection) {
            // 文本卡片链接的规则：
            // 1. 一个是紫色插头，一个是蓝色插座
            const isStartChain = startPort.classList.contains('text-card-chain-port');
            const isEndSocket = endPort.classList.contains('text-card-port');
            
            // 2. 防止形成环
            if (isStartChain && isEndSocket) {
                return !this.wouldFormLoop(startPort, endPort);
            }
            return false;
        }

        // 原有的提示词卡片连接规则
        const isStartPrompt = startPort.classList.contains('connection-port');
        const isEndText = endPort.classList.contains('text-card-port');
        const isStartText = startPort.classList.contains('text-card-port');
        const isEndPrompt = endPort.classList.contains('connection-port');

        return (isStartPrompt && isEndText) || (isStartText && isEndPrompt);
    }

    // 检查是否会形成环
    wouldFormLoop(startPort, endPort) {
        const startCard = startPort.closest('.paragraph-card');
        const endCard = endPort.closest('.paragraph-card');
        
        // 检查是否已经存在从终点到起点的路径
        const visited = new Set();
        const checkPath = (currentCard) => {
            if (currentCard === startCard) return true;
            if (visited.has(currentCard)) return false;
            
            visited.add(currentCard);
            const chainPort = currentCard.querySelector('.text-card-chain-port');
            if (!chainPort) return false;
            
            const connectionId = this.portConnections.get(chainPort.dataset.cardId);
            if (!connectionId) return false;
            
            const connection = this.connections.get(connectionId);
            if (!connection) return false;
            
            const nextCard = connection.endPort.closest('.paragraph-card');
            return checkPath(nextCard);
        };
        
        return checkPath(endCard);
    }

    // 创建贝塞尔曲线路径
    createCurvePath(startX, startY, endX, endY, actualStartPort) {
        console.log("[Path] createCurvePath called with:", { startX, startY, endX, endY, actualStartPort });
        const dx = endX - startX;
        const dy = endY - startY;

        const isChainConnection = actualStartPort?.classList.contains('text-card-chain-port');
        console.log("[Path] isChainConnection:", isChainConnection, "actualStartPort:", actualStartPort);
        
        if (isChainConnection) {
            const distance = Math.abs(dy); 
            const controlY1 = startY + dy * 0.5; 
            const controlY2 = endY - 60; 
            
            if (startY > endY) {
                return `M ${startX} ${startY} C ${startX} ${startY - distance * 0.5}, ${endX} ${controlY2}, ${endX} ${endY}`;
            } else {
                return `M ${startX} ${startY} C ${startX} ${controlY1}, ${endX} ${controlY2}, ${endX} ${endY}`;
            }
        } else {
            const controlX1 = startX + dx * 0.3; 
            const controlY1 = startY;
            const controlX2 = endX - dx * 0.7;   
            const controlY2 = endY;
            return `M ${startX} ${startY} C ${controlX1} ${controlY1}, ${controlX2} ${controlY2}, ${endX} ${endY}`;
        }
    }

    // 获取提示词卡片实例
    getPromptCard(port) {
        const cardElement = port.closest('.prompt-card');
        if (!cardElement) return null;
        return window.cardManager.cards.get(cardElement.id);
    }

    // 获取文本卡片元素
    getTextCard(port) {
        return port.closest('.paragraph-card');
    }

    // 更新所有连接线的位置
    updateConnections() {
        console.log("[UpdateConn] updateConnections called. Number of connections:", this.connections.size);
        
        // 检查是否正在编辑
        if (this.isEditingTextCard) {
            console.log("[UpdateConn] Text card is being edited, ensuring all connections are visible");
            // 在编辑过程中，确保所有连线可见 - 无论它们之前是什么状态
            document.querySelectorAll('.connection-line:not(.temp)').forEach(line => {
                // 无条件确保所有连线可见
                const originalOpacity = line.getAttribute('data-original-opacity') || '1';
                if (line.style.opacity === '0' || parseFloat(line.style.opacity) < 0.9) {
                    line.style.opacity = originalOpacity;
                }
                
                // 确保已添加锁定标记
                if (!line.classList.contains('editing-locked')) {
                    line.classList.add('editing-locked');
                }
            });
        }
        
        // 更新所有连线位置
        this.connections.forEach((connection, connectionId) => {
            if (!connection || !connection.startPort || !connection.endPort || !connection.line) {
                console.warn("[UpdateConn] Skipping invalid connection:", connectionId);
                return;
            }
            
            const startRect = connection.startPort.getBoundingClientRect();
            const endRect = connection.endPort.getBoundingClientRect();
            
            const startX = startRect.left + startRect.width / 2;
            const startY = startRect.top + startRect.height / 2;
            const endX = endRect.left + endRect.width / 2;
            const endY = endRect.top + endRect.height / 2;
            
            const path = this.createCurvePath(startX, startY, endX, endY, connection.startPort);
            connection.line.setAttribute('d', path);
            
            if (connection.startPort.classList.contains('text-card-chain-port')) {
                connection.line.setAttribute('stroke', '#90A4AE');
            } else if (connection.startPort.classList.contains('connection-port')) {
                connection.line.setAttribute('stroke', 'var(--color-success)');
            }
            
            // 确保编辑锁定状态的连线始终可见
            if (connection.line.classList.contains('editing-locked')) {
                connection.line.style.opacity = '1';
            }
        });
        console.log("[UpdateConn] updateConnections finished.");
    }

    // 处理文本卡片之间的链接
    handleChainConnection(startPort, endPort) {
        const startCard = startPort.closest('.paragraph-card');
        const endCard = endPort.closest('.paragraph-card');
        
        // 记录链接关系
        this.chainConnections.set(startCard.dataset.cardId, endCard.dataset.cardId);
        
        // 新增：在此处调用对齐函数
        if (startCard) { // 确保 startCard 存在
            this.alignChainedTextCards(startCard);
        } else if (endCard) { // 或者使用 endCard
             this.alignChainedTextCards(endCard);
        }
    }

    // 处理提示词卡片的连接
    handlePromptConnection(startPort, endPort) {
        const promptPort = startPort.classList.contains('connection-port') ? startPort : endPort;
        const textPort = startPort.classList.contains('text-card-port') ? startPort : endPort;
        const promptCard = this.getPromptCard(promptPort);
        const textCard = this.getTextCard(textPort);

        if (promptCard && textCard) {
            const portIndex = parseInt(promptPort.dataset.portId.split('_port_')[1]) - 1;
            // 获取链接文本，包括所有链接的卡片
            const content = this.getCombinedContent(textCard);
            promptCard.updateConnection(portIndex, content);
        }
    }

    // 获取组合后的文本内容
    getCombinedContent(startCard) {
        const contents = [];
        let currentCard = startCard;
        const visited = new Set();

        while (currentCard && !visited.has(currentCard.dataset.cardId)) {
            visited.add(currentCard.dataset.cardId);
            contents.push(currentCard.querySelector('.card-content').textContent);

            // 查找下一个链接的卡片
            const chainPort = currentCard.querySelector('.text-card-chain-port');
            if (!chainPort) break;

            const connectionId = this.portConnections.get(chainPort.dataset.cardId);
            if (!connectionId) break;

            const connection = this.connections.get(connectionId);
            if (!connection) break;

            currentCard = connection.endPort.closest('.paragraph-card');
            if (visited.has(currentCard?.dataset.cardId)) break;
        }

        return contents.join('\\n');
    }

    // 清除所有连接
    clearAllConnections() {
        // 获取所有端口
        const allPorts = document.querySelectorAll('.text-card-port, .text-card-chain-port, .connection-port');
        
        // 记录所有将被清除的连接
        if (typeof window.logConnectionOperation === 'function') {
            for (const [connectionId, connection] of this.connections.entries()) {
                const startCard = connection.startPort.closest('.paragraph-card, .prompt-card');
                const endCard = connection.endPort.closest('.paragraph-card, .prompt-card');
                window.logConnectionOperation('disconnect', startCard, endCard, connectionId);
            }
        }
        
        // 重置每个端口的状态
        allPorts.forEach(port => {
            // 移除所有连接相关的类
            port.classList.remove('connected', 'prompt-connected', 'chain-connected');
            
            // 重置SVG路径
            if (port.classList.contains('text-card-port')) {
                // 重置蓝色插座的SVG
                const path = port.querySelector('path');
                path.setAttribute('d', 'M 512 256 C 512 114.615112 397.384888 0 256 0 C 114.615105 0 0 114.615112 0 256 C 0 397.384888 114.615105 512 256 512 C 397.384888 512 512 397.384888 512 256 Z M 40 256 C 40 136.706482 136.706497 40 256 40 C 375.293518 40 472 136.706482 472 256 C 472 375.293518 375.293518 472 256 472 C 136.706497 472 40 375.293518 40 256 Z M 255.27803 429.907074 C 159.728485 429.907074 82 352.171173 82 256.629089 C 82 161.086945 159.732193 83.354767 255.27803 83.354767 C 350.816406 83.354767 428.552307 161.086945 428.552307 256.629089 C 428.552307 352.174866 350.816406 429.907074 255.27803 429.907074 Z M 181.997467 230.213196 C 167.426392 230.213196 155.581589 242.061707 155.581589 256.629089 C 155.581589 271.196442 167.426392 283.044922 181.997467 283.044922 C 196.564819 283.044922 208.41333 271.196442 208.41333 256.629089 C 208.41333 242.061707 196.564819 230.213196 181.997467 230.213196 Z M 330.441895 230.213196 C 315.870789 230.213196 304.022308 242.061707 304.022308 256.629089 C 304.022308 271.196442 315.870789 283.044922 330.441895 283.044922 C 345.005524 283.044922 356.857788 271.196442 356.857788 256.629089 C 356.857788 242.061707 345.005524 230.213196 330.441895 230.213196 Z');
                
                // 移除第二个路径（如果存在）
                const path2 = port.querySelector('path:nth-child(2)');
                if (path2) {
                    path2.remove();
                }
            } else if (port.classList.contains('text-card-chain-port') || 
                      port.classList.contains('connection-port')) {
                // 重置紫色插头和黄色插座的SVG
                const path = port.querySelector('path');
                path.setAttribute('d', 'M 285.289001 471.220001 L 285.289001 512 L 226.710999 512 L 226.710999 471.220001 L 208.067993 471.220001 C 193.807007 471.220001 182.238998 459.653015 182.238998 445.391998 L 182.238998 369.692993 C 134.914001 348.251007 101.968002 300.639008 101.968002 245.307007 L 101.968002 188.338013 L 101.969002 188.338013 L 101.969002 121.496002 L 158.378006 121.496002 L 158.378006 13.533997 C 158.378006 6.059998 164.431 0 171.904999 0 L 193.526993 0 C 201.001007 0 207.054001 6.059998 207.052994 13.533997 L 207.052994 121.496002 L 304.945007 121.496002 L 304.945007 13.533997 C 304.945007 6.059998 311.005005 0 318.471985 0 L 340.10199 0 C 347.569 0 353.622009 6.059998 353.622009 13.533997 L 353.622009 121.496002 L 410.032013 121.496002 L 410.032013 203.458008 L 410.031006 203.458008 L 410.031006 245.307007 C 410.031006 300.639008 377.09201 348.252014 329.76001 369.692993 L 329.76001 445.391998 C 329.76001 459.653015 318.199005 471.220001 303.931 471.220001 L 285.289001 471.220001 Z');
            }
        });

        // 移除所有连接线
        this.svgContainer.innerHTML = '';
        
        // 清空连接记录
        this.connections.clear();
        this.portConnections.clear();
        this.chainConnections.clear();

        // 新增：清除所有组容器
        console.log("[ClearAll] Clearing all group containers. Current groups:", new Map(this.groupContainers));
        for (const [headCardId, groupData] of this.groupContainers.entries()) {
            if (groupData.containerElement && typeof groupData.containerElement.remove === 'function') {
                groupData.containerElement.remove();
                console.log(`[ClearAll] Removed container for head: ${headCardId}`);
            }
        }
        this.groupContainers.clear();
        console.log("[ClearAll] All group containers map cleared.");
    }

    // 添加或修改 createConnection 方法，确保它能与多连接逻辑兼容
    createConnection(startPort, endPort) {
        console.log('this.svgContainer:', this.svgContainer);
        // 确保 this.svgContainer 是一个有效的 SVG 元素
        if (!this.svgContainer || typeof this.svgContainer.appendChild !== 'function') {
            console.error('SVG container is not valid!', this.svgContainer);
            return; // 如果容器无效，则不继续执行
        }

        if (!this.canConnect(startPort, endPort)) {
            return null;
        }
        
        // 生成唯一的连接ID
        const connectionId = `conn_${startPort.dataset.portId || startPort.dataset.cardId}_to_${endPort.dataset.portId || endPort.dataset.cardId}_${Date.now()}`;
        
        // 创建SVG连接线
        const startRect = startPort.getBoundingClientRect();
        const endRect = endPort.getBoundingClientRect();
        const startX = startRect.left + startRect.width / 2;
        const startY = startRect.top + startRect.height / 2;
        const endX = endRect.left + endRect.width / 2;
        const endY = endRect.top + endRect.height / 2;
        
        // 调用修改后的 createCurvePath
        const path = this.createCurvePath(startX, startY, endX, endY, startPort);
        const line = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        line.setAttribute('d', path);
        line.classList.add('connection-line');
        line.dataset.connectionId = connectionId; // 存储ID，方便查找

        // 为连接线添加双击删除功能
        line.addEventListener('dblclick', (e) => {
            console.log('[DblClick] Connection line double-clicked! ID:', connectionId, "Line element:", line);
            e.stopPropagation();
            e.preventDefault();

            // 1. 尝试立即清除任何已有的文本选择
            if (window.getSelection) {
                const selection = window.getSelection();
                if (selection.rangeCount > 0) {
                    selection.removeAllRanges();
                }
            } else if (document.selection && document.selection.empty) { // 兼容旧版IE
                document.selection.empty();
            }

            // 2. 主动使当前活动元素失焦
            if (document.activeElement && typeof document.activeElement.blur === 'function') {
                document.activeElement.blur();
            }

            // 3. 临时禁止文本选择 (应用到SVG容器的父级或body)
            //    最好是应用到包含所有卡片和SVG连接线的那个主要工作区容器
            const interactiveArea = this.svgContainer.parentElement || document.body;
            interactiveArea.classList.add('noselect'); // 确保 .noselect CSS 类已定义

            showConfirm('确定要删除这条连线吗？').then((confirmed) => {
                if (confirmed) {
                    console.log(`[DblClick] User confirmed deletion for connection: ${connectionId}`);
                    
                    // 在调用 removeSingleConnection 之前记录一下当前连接信息，防止在方法内找不到
                    const connection = this.connections.get(connectionId);
                    if (connection && typeof window.logConnectionOperation === 'function') {
                        const startCard = connection.startPort.closest('.paragraph-card, .prompt-card');
                        const endCard = connection.endPort.closest('.paragraph-card, .prompt-card');
                        window.logConnectionOperation('disconnect', startCard, endCard, connectionId);
                    }
                    
                    // 然后调用移除方法
                    this.removeSingleConnection(connectionId);
                } else {
                    console.log(`[DblClick] User cancelled deletion for connection: ${connectionId}`);
                }
            }).finally(() => {
                // 4. 延迟一小段时间后恢复文本选择，以捕获可能的异步选择行为
                setTimeout(() => {
                    interactiveArea.classList.remove('noselect');
                }, 100); // 100毫秒延迟，可以尝试调整
            });
        });

        console.log('Appending line to svgContainer:', line);
        this.svgContainer.appendChild(line);
        console.log('Line appended.');
        
        // 添加连接信息
        this.connections.set(connectionId, {
            startPort: startPort,
            endPort: endPort,
            line: line,
            timestamp: Date.now() // 确保时间戳存在
        });
        
        // 更新端口的连接状态
        startPort.classList.add('connected');
        endPort.classList.add('connected');
        
        // 记录连接关系
        this.addPortConnection(startPort, endPort, connectionId);

        // 如果是文本卡片之间的链接，添加特殊样式
        if (startPort.classList.contains('text-card-chain-port')) {
            endPort.classList.add('chain-connected');
            // 添加特殊类名用于CSS样式区分
            line.classList.add('chain-connection-line');
            // 直接设置连线颜色
            line.setAttribute('stroke', '#90A4AE');
            // 处理链式连接（这会创建链式卡片容器和组合ID）
            this.handleChainConnection(startPort, endPort);
        } else if (startPort.classList.contains('connection-port')) {
            endPort.classList.add('prompt-connected');
            // 处理提示词连接
            this.handlePromptConnection(startPort, endPort);
        }

        // 记录连接操作（移到链式连接处理之后，确保组合ID已生成）
        if (typeof window.logConnectionOperation === 'function') {
            const startCard = startPort.closest('.paragraph-card, .prompt-card');
            const endCard = endPort.closest('.paragraph-card, .prompt-card');
            window.logConnectionOperation('connect', startCard, endCard, connectionId);
        }
        
        return connectionId;
    }

    // 新增方法：获取文本卡片连接到的所有Prompt卡片，按连接时间排序
    getConnectedPromptCards(textCard) {
        if (!textCard) return [];
        
        const textPort = textCard.querySelector('.text-card-port');
        if (!textPort) return [];
        
        const portId = textPort.dataset.cardId;
        const promptConnections = this.portConnections.get(`${portId}_prompt`);
        
        if (!promptConnections) return [];
        
        // 处理连接数组
        let connections = Array.isArray(promptConnections) ? promptConnections : [promptConnections];
        
        // 如果连接保存为对象数组（带时间戳），按时间戳排序
        if (connections.length > 0 && typeof connections[0] === 'object') {
            connections.sort((a, b) => a.timestamp - b.timestamp);
            connections = connections.map(conn => conn.id);
        } else {
            // 否则按连接在connections map中记录的时间戳排序
            connections.sort((a, b) => {
                const connA = this.connections.get(a);
                const connB = this.connections.get(b);
                return (connA?.timestamp || 0) - (connB?.timestamp || 0);
            });
        }
        
        // 获取对应的Prompt卡片
        return connections
            .map(connectionId => {
                const connection = this.connections.get(connectionId);
                if (!connection) return null;
                
                const promptPort = connection.startPort;
                if (!promptPort || !promptPort.classList.contains('connection-port')) return null;
                
                return this.getPromptCard(promptPort);
            })
            .filter(card => card !== null);
    }

    // 新增：自动对齐链式连接的文本卡片 
    async alignChainedTextCards(triggeredCardElement) {
        console.log("[Align] alignChainedTextCards triggered with card:", triggeredCardElement);
        if (!triggeredCardElement || !triggeredCardElement.dataset || !triggeredCardElement.dataset.cardId) {
            console.warn("[Align] Invalid triggeredCardElement or missing cardId:", triggeredCardElement);
            return;
        }

        let headCardId = triggeredCardElement.dataset.cardId;
        // ... (代码找到真正的链头部 headCardId) ...
        // 1. 找到链的真正头部 (代码同前)
        let currentIterationLimit = 0;
        const maxIterations = 100; // 为避免无限循环，设置迭代上限

        while (currentIterationLimit < maxIterations) {
            currentIterationLimit++;
            let foundPrevious = false;
            if (this.chainConnections && typeof this.chainConnections.entries === 'function') {
                for (const [prevCardId, nextCardId] of this.chainConnections.entries()) {
                    if (nextCardId === headCardId) {
                        headCardId = prevCardId;
                        foundPrevious = true;
                        break;
                    }
                }
            } else {
                console.warn("[Align] this.chainConnections is not a valid Map for finding head.");
                return; // 或者处理错误
            }
            if (!foundPrevious) {
                break;
            }
        }
         if (currentIterationLimit >= maxIterations) {
            console.warn("[Align] Reached iteration limit while finding head card for triggered:", triggeredCardElement.dataset.cardId);
            // return; //  可能需要更优雅地处理这种情况
        }
        const headCardElement = document.querySelector(`[data-card-id="${headCardId}"]`);
        console.log(`[Align] Attempting to find head card element in DOM with selector: [data-card-id="${headCardId}"]`, headCardElement);
        
        if (!headCardElement) {
            console.warn(`[Align] Head card element not found in DOM for data-card-id: ${headCardId}`);
            // 如果头部卡片都找不到了，那它之前关联的组容器（如果有的话）也应该被清理
            if (this.groupContainers.has(headCardId)) {
                console.log(`[Align] Head element ${headCardId} not found. Removing its potential group container.`);
                const oldContainerData = this.groupContainers.get(headCardId);
                if (oldContainerData && oldContainerData.containerElement) {
                    oldContainerData.containerElement.remove();
                }
                this.groupContainers.delete(headCardId);
            }
            return;
        }

        // 2. 收集链中的所有卡片元素 (代码同前)
        const chainedCardElements = [];
        let currentCardInChain = headCardElement;
        currentIterationLimit = 0; // 重置迭代计数器

        console.log("[Align] Starting to collect chained cards from head:", headCardElement);
        while (currentCardInChain && currentIterationLimit < maxIterations) {
            currentIterationLimit++;
            chainedCardElements.push(currentCardInChain);
            const currentCardId = currentCardInChain.dataset.cardId;
            const nextCardIdInChain = this.chainConnections && typeof this.chainConnections.get === 'function' ? this.chainConnections.get(currentCardId) : null;
            if (nextCardIdInChain) {
                const nextCardElement = document.querySelector(`[data-card-id="${nextCardIdInChain}"]`);
                if (!nextCardElement) { // 如果链中的下一个卡片在DOM中找不到，就中断
                    console.warn(`[Align] Next card ${nextCardIdInChain} in chain not found in DOM. Stopping chain collection.`);
                    break;
                }
                if (chainedCardElements.includes(nextCardElement)) { // 防止循环引用导致的死循环
                    console.warn(`[Align] Detected loop in chain collection at ${nextCardIdInChain}. Stopping.`);
                    break;
                }
                currentCardInChain = nextCardElement;
            } else {
                break;
            }
        }
        if (currentIterationLimit >= maxIterations) {
            console.warn("[Align] Reached iteration limit while collecting chained cards for head:", headCardId);
        }
        console.log("[Align] Collected chainedCardElements:", chainedCardElements.map(c => c.dataset.cardId));
        
        // 3. 计算并应用新位置
        if (chainedCardElements.length > 1) {
            // ... (卡片对齐和连接线更新的逻辑，同之前) ...
            console.log("[Align] More than one card in chain, proceeding to align.");
            const verticalSpacing = 20; // 卡片间的垂直间距
            const headStyle = headCardElement.style || {};
            const computedStyle = getComputedStyle(headCardElement);

            const referenceX = parseFloat(headStyle.left || computedStyle.left);
            let currentY = parseFloat(headStyle.top || computedStyle.top);

            if (isNaN(referenceX) || isNaN(currentY)) {
                console.error("[Align] Failed to parse initial coordinates for head card. X:", headStyle.left, computedStyle.left, "Y:", headStyle.top, computedStyle.top);
                return; // 如果无法获取头部卡片的初始位置，则无法继续对齐
            }

            const originalTransitions = new Map();
            chainedCardElements.forEach(el => {
                originalTransitions.set(el, el.style.transition);
                el.style.transition = 'none';
            });
            chainedCardElements.forEach(el => void el.offsetHeight); // 强制回流

            for (let i = 0; i < chainedCardElements.length; i++) {
                const cardToAlign = chainedCardElements[i];
                if (i > 0) {
                    const previousCard = chainedCardElements[i-1];
                    // 确保 previousCard 仍然在DOM中并且有有效的尺寸
                     if (!document.body.contains(previousCard)) {
                        console.warn(`[Align] Previous card ${previousCard.dataset.cardId} is no longer in DOM. Alignment might be incorrect.`);
                        //  可以考虑在这里停止，或者基于最后有效位置继续，但这会比较复杂
                        break; 
                    }
                    const previousCardRect = previousCard.getBoundingClientRect(); // 或者使用 offsetHeight 如果父容器没有变换
                    currentY += previousCardRect.height + verticalSpacing;
                    cardToAlign.style.top = currentY + 'px';
                }
                cardToAlign.style.left = referenceX + 'px';
                 void cardToAlign.offsetHeight; // 强制重绘/回流
            }

            await Promise.resolve(); // 等待一个微任务，确保样式已应用
            this.updateConnections(); // 更新连接线

            chainedCardElements.forEach(el => {
                el.style.transition = originalTransitions.get(el) || '';
            });
            console.log("[Align] alignChainedTextCards finished card positioning.");


            // --- 组容器处理 ---
            const headCardOfNewChain = chainedCardElements[0];
            const headCardIdOfNewChain = headCardOfNewChain.dataset.cardId;

            this.createOrUpdateGroupContainer(headCardOfNewChain, chainedCardElements);
            console.log(`[Align] Main group container created/updated for head: ${headCardIdOfNewChain}`);

            // 新增逻辑：清理那些其头部卡片现在是新大组的子成员的旧组容器
            for (const cardInNewChain of chainedCardElements) {
                const cardInNewChainId = cardInNewChain.dataset.cardId;
                // 跳过新大组的头部本身
                if (cardInNewChainId === headCardIdOfNewChain) {
                    continue;
                }

                // 检查这张卡片之前是否是某个（现在已失效的）组的头部
                if (this.groupContainers.has(cardInNewChainId)) {
                    const oldContainerData = this.groupContainers.get(cardInNewChainId);
                    if (oldContainerData && oldContainerData.containerElement) {
                        console.log(`[Align] Card ${cardInNewChainId} (was a head) is now part of chain ${headCardIdOfNewChain}. Removing its old group container.`);
                        oldContainerData.containerElement.remove();
                    }
                    this.groupContainers.delete(cardInNewChainId); // 从映射中移除
                    console.log(`[Align] Deleted ${cardInNewChainId} from groupContainers map.`);
                }
            }
        } else {
            // 如果链的长度小于等于1 (即不成链或只有一个卡片)
            // 那么之前由 headCardElement (即追踪到的最顶层头部) 所领导的组容器（如果存在）应该被移除
            const finalHeadCardId = headCardElement?.dataset.cardId; // headCardElement 是从 triggeredCardElement 向上追溯到的头部
            if (finalHeadCardId) {
                console.log(`[Align] Chain from (potential) head ${finalHeadCardId} dissolved or is too short (length ${chainedCardElements.length}).`);
                if (this.groupContainers.has(finalHeadCardId)) {
                    console.log(`[Align] Removing group container for dissolved/short chain head: ${finalHeadCardId}.`);
                    const oldContainerData = this.groupContainers.get(finalHeadCardId);
                    if (oldContainerData && oldContainerData.containerElement) {
                        oldContainerData.containerElement.remove();
                    }
                    this.groupContainers.delete(finalHeadCardId);
                    console.log(`[Align] Deleted ${finalHeadCardId} from groupContainers map.`);
                } else {
                     console.log(`[Align] No group container was registered for ${finalHeadCardId} to remove.`);
                }
            } else {
                console.warn(`[Align] Chain too short, but failed to identify a definitive head from triggeredCardElement to clean up its group.`);
            }
        }
        console.log("[Align] alignChainedTextCards finished.");
    }

    createOrUpdateGroupContainer(headCardElement, childCardElements) {
        const headCardId = headCardElement.dataset.cardId;
        const childCardIds = new Set(childCardElements.map(el => el.dataset.cardId));

        let containerData = this.groupContainers.get(headCardId);
        let containerElement;

        if (containerData) {
            containerElement = containerData.containerElement;
            console.log(`[Group] Updating existing container for head: ${headCardId}`);

            // 更新现有容器的组合ID（链成员可能发生变化）
            const chainId = this.generateChainId(childCardElements);
            if (chainId) {
                containerElement.dataset.chainId = chainId;
                console.log(`[Group] Updated chain ID: ${chainId} for existing container`);
                console.log(`[Group] Existing container element:`, containerElement);
                console.log(`[Group] Existing container classes:`, containerElement.classList.toString());
            } else {
                console.warn(`[Group] Failed to generate chain ID for existing container with cards:`, childCardElements);
            }
        } else {
            containerElement = document.createElement('div');
            containerElement.classList.add('card-group-container', 'chain-group-container');
            containerElement.dataset.headCardId = headCardId; // 关联回头卡片

            // 生成链式卡片的组合ID
            const chainId = this.generateChainId(childCardElements);
            if (chainId) {
                containerElement.dataset.chainId = chainId;
                console.log(`[Group] Generated chain ID: ${chainId} for container`);
            }

            // 确保容器在卡片之下，但在主背景之上
            containerElement.style.zIndex = '0'; // 或者一个合适的值，比卡片的 z-index 小
            document.querySelector('.paragraph-container').appendChild(containerElement); // 或者其他合适的父容器
            console.log(`[Group] Created new container for head: ${headCardId}`);
        }

        // 多次强制重排确保获取最新的卡片尺寸
        // 特别是在收起/展开操作后，CSS变化可能需要多次重排才能完全生效
        for (let i = 0; i < 3; i++) {
            childCardElements.forEach(card => {
                card.offsetHeight; // 强制重排
                card.offsetWidth;  // 强制重排
            });
        }

        // 重新计算边界 - 使用实际的卡片尺寸
        let minX = Infinity, minY = Infinity, maxX = 0, maxY = 0;
        const padding = 20; // 容器内边距

        for (const cardEl of childCardElements) {
            const style = getComputedStyle(cardEl);
            const cardLeft = parseFloat(style.left);
            const cardTop = parseFloat(style.top);

            // 获取实际渲染尺寸，确保包含收起状态的变化
            const cardWidth = cardEl.offsetWidth;
            const cardHeight = cardEl.offsetHeight;

            // 获取边界框信息作为备用
            const rect = cardEl.getBoundingClientRect();
            const containerRect = cardEl.parentElement.getBoundingClientRect();

            // 使用更可靠的尺寸计算
            const actualWidth = Math.max(cardWidth, rect.width);
            const actualHeight = Math.max(cardHeight, rect.height);

            // 添加调试信息
            console.log(`[Group] Card ${cardEl.dataset.cardId}: position(${cardLeft}, ${cardTop}), size(${actualWidth}x${actualHeight}), collapsed: ${cardEl.classList.contains('collapsed')}`);
            console.log(`[Group] Card ${cardEl.dataset.cardId}: offset(${cardWidth}x${cardHeight}), rect(${rect.width}x${rect.height})`);

            minX = Math.min(minX, cardLeft);
            minY = Math.min(minY, cardTop);
            maxX = Math.max(maxX, cardLeft + actualWidth);
            maxY = Math.max(maxY, cardTop + actualHeight);
        }

        const containerLeft = minX - padding;
        const containerTop = minY - padding;
        const containerWidth = maxX - minX + 2 * padding;
        const containerHeight = maxY - minY + 2 * padding;

        console.log(`[Group] Container bounds calculation:`);
        console.log(`[Group] - minX=${minX}, minY=${minY}, maxX=${maxX}, maxY=${maxY}`);
        console.log(`[Group] - Final bounds: left=${containerLeft}, top=${containerTop}, width=${containerWidth}, height=${containerHeight}`);
        console.log(`[Group] - Previous container size: ${containerElement.style.width} x ${containerElement.style.height}`);

        containerElement.style.left = containerLeft + 'px';
        containerElement.style.top = containerTop + 'px';
        containerElement.style.width = containerWidth + 'px';
        containerElement.style.height = containerHeight + 'px';

        // 强制重绘容器
        containerElement.offsetHeight;



        // 调试：输出容器的实际渲染尺寸
        console.log(`[Group] Container actual size: ${containerElement.offsetWidth}x${containerElement.offsetHeight}, style: ${containerElement.style.width}x${containerElement.style.height}`);
        // 你可能还需要设置 position: absolute for the containerElement

        this.groupContainers.set(headCardId, { containerElement, childCardIds });
        console.log(`[Group] Stored group container for head ${headCardId} with child IDs:`, Array.from(childCardIds));
        console.log(`[Group] Current groupContainers map:`, this.groupContainers);

        // 添加拖动逻辑
        this.makeGroupDraggable(containerElement, childCardElements);
    }

    // 添加一个测试方法，用于验证容器更新
    testContainerUpdate(cardId) {
        console.log(`[Test] Testing container update for card: ${cardId}`);
        const card = document.querySelector(`[data-card-id="${cardId}"]`);
        if (!card) {
            console.log(`[Test] Card ${cardId} not found`);
            return;
        }

        console.log(`[Test] Card ${cardId} current size: ${card.offsetWidth}x${card.offsetHeight}`);
        console.log(`[Test] Card ${cardId} collapsed: ${card.classList.contains('collapsed')}`);

        this.updateContainerForCard(card);
    }

    makeGroupDraggable(containerElement, childCardElements) {
        let offsetX, offsetY, isDragging = false;
        let initialChildPositions = new Map();
        let connLines = [];

        containerElement.onmousedown = (e) => {
            if (e.target !== containerElement) return;
            
            // 检查是否有卡片正在编辑，如果有，不启动拖动
            if (this.isEditingTextCard || document.querySelector('.paragraph-card[data-editable="true"]') !== null) {
                console.log("[GroupDrag] Card is being edited, preventing group drag");
                return;
            }

            isDragging = true;
            containerElement.classList.add('dragging');
            
            const containerRect = containerElement.getBoundingClientRect();
            offsetX = e.clientX - containerRect.left;
            offsetY = e.clientY - containerRect.top;

            initialChildPositions.clear();
            for (const child of childCardElements) {
                initialChildPositions.set(child, {
                    left: parseFloat(child.style.left || 0), 
                    top: parseFloat(child.style.top || 0)    
                });
            }
            const initialContainerLeft = parseFloat(containerElement.style.left || 0); 
            const initialContainerTop = parseFloat(containerElement.style.top || 0);   

            // 在拖动开始时隐藏所有未锁定的连接线
            connLines = Array.from(document.querySelectorAll('.connection-line:not(.temp):not(.editing-locked)'));
            console.log(`[DragStart] Found ${connLines.length} unlocked connection lines to hide`);
            connLines.forEach(line => {
                line.setAttribute('data-original-opacity', line.style.opacity || '1');
                line.style.opacity = '0';
            });
            
            document.onmousemove = (moveEvent) => {
                if (!isDragging) return;
                moveEvent.preventDefault();

                const parentRect = containerElement.offsetParent.getBoundingClientRect();
                const newContainerX = moveEvent.clientX - parentRect.left - offsetX;
                const newContainerY = moveEvent.clientY - parentRect.top - offsetY;
                
                const deltaX = newContainerX - initialContainerLeft;
                const deltaY = newContainerY - initialContainerTop;

                containerElement.style.left = newContainerX + 'px';
                containerElement.style.top = newContainerY + 'px';

                for (const child of childCardElements) {
                    const initialPos = initialChildPositions.get(child);
                    if (initialPos) { 
                        child.style.left = (initialPos.left + deltaX) + 'px';
                        child.style.top = (initialPos.top + deltaY) + 'px';
                    }
                }
            };

            document.onmouseup = () => {
                if (!isDragging) return;
                
                isDragging = false; 
                containerElement.classList.remove('dragging');
                document.onmousemove = null;
                document.onmouseup = null;
                
                // 关键改进：多阶段更新策略
                console.log("[DragEnd] Starting multi-phase connection update");
                
                // 阶段1：立即强制重绘所有卡片位置
                for (const child of childCardElements) {
                    // 这会强制浏览器重新计算节点位置
                    void child.offsetHeight;
                }
                
                // 阶段2：延迟1-执行第一次连接更新
                setTimeout(() => {
                    this.updateConnections();
                    console.log("[DragEnd] Phase 1 connection update complete");
                    
                    // 阶段3：延迟2-执行第二次连接更新并显示连接线
                    setTimeout(() => {
                        this.updateConnections();
                        console.log("[DragEnd] Phase 2 connection update complete");
                        
                        // 阶段4：延迟3-执行第三次连接更新并恢复连接线可见性
                        setTimeout(() => {
                            this.updateConnections();
                            console.log("[DragEnd] Phase 3 connection update complete");
                            
                            // 恢复连接线可见性
                            connLines.forEach(line => {
                                const originalOpacity = line.getAttribute('data-original-opacity') || '1';
                                line.style.transition = 'opacity 0.15s';
                                line.style.opacity = originalOpacity;
                                
                                setTimeout(() => {
                                    line.style.transition = '';
                                }, 150);
                            });
                            console.log(`[DragEnd] Restored visibility of ${connLines.length} connection lines`);
                            
                            // 阶段5：特殊情况处理-最终检查
                            setTimeout(() => {
                                this.updateConnections();
                                console.log("[DragEnd] Final connection update complete");
                            }, 100);
                        }, 50);
                    }, 30);
                }, 20);
            };
        };

        // 添加双击事件处理，防止双击容器时意外影响连线显示
        containerElement.addEventListener('dblclick', (e) => {
            // 如果双击的是容器本身（不是内部的卡片），阻止事件传播
            if (e.target === containerElement) {
                e.stopPropagation();
                e.preventDefault();
                console.log('[GroupContainer] Double-click on container prevented');
            }
        });

        // 添加鼠标移动事件监听器，只在容器边缘显示抓握手势
        containerElement.addEventListener('mousemove', (e) => {
            if (e.target === containerElement) {
                const rect = containerElement.getBoundingClientRect();
                const x = e.clientX - rect.left;
                const y = e.clientY - rect.top;
                const edgeThreshold = 12; // 边缘区域的像素宽度

                // 检查是否在边缘区域
                const isNearEdge = x < edgeThreshold ||
                                   y < edgeThreshold ||
                                   x > rect.width - edgeThreshold ||
                                   y > rect.height - edgeThreshold;

                containerElement.style.cursor = isNearEdge ? 'grab' : 'default';
            }
        });

        // 鼠标离开容器时重置鼠标样式
        containerElement.addEventListener('mouseleave', () => {
            containerElement.style.cursor = 'default';
        });
    }
    
    // 当连接断开时，需要更复杂的逻辑来处理容器的更新/移除
    // 例如，在 removeSingleConnection 或 removePortConnection 中
    // 当一个连接被移除后，检查这个连接是否属于某个组，如果是，则更新或移除该组容器
    // 这部分的实现会比较复杂，需要仔细考虑各种情况
    removeSingleConnection(connectionId) {
        console.log(`[RemoveConn] Attempting to remove connection: ${connectionId}`);
        const connection = this.connections.get(connectionId);

        if (!connection) {
            console.warn(`[RemoveConn] Connection ${connectionId} not found in this.connections.`);
            return;
        }
        console.log(`[RemoveConn] Found connection object:`, connection);
        console.log(`[RemoveConn] Line element to remove:`, connection.line);

        const startCardElement = connection.startPort.closest('.paragraph-card');
        const endCardElement = connection.endPort.closest('.paragraph-card');

        // 1. 视觉移除
        if (connection.line && typeof connection.line.remove === 'function') {
            connection.line.remove();
            console.log(`[RemoveConn] Called line.remove() for ${connectionId}.`);
            // 额外检查一下是否还在DOM中
            if (connection.line.parentNode) {
                console.warn(`[RemoveConn] Line for ${connectionId} still in DOM after remove. Parent:`, connection.line.parentNode);
            } else {
                console.log(`[RemoveConn] Line for ${connectionId} successfully removed from DOM.`);
            }
        } else {
            console.warn(`[RemoveConn] connection.line is invalid or has no remove method for ${connectionId}:`, connection.line);
        }

        // 2. 状态清理 (核心部分)
        // 从 this.connections 中移除
        this.connections.delete(connectionId);
        console.log(`[RemoveConn] Deleted ${connectionId} from this.connections. Current size:`, this.connections.size);
        
        // 清理 portConnections, chainConnections, 和端口的CSS类
        // 这是上一轮我们讨论的 cleanupPortAndChainStatesForConnection 的具体实现
        this.cleanupStatesAfterConnectionRemoval(connection.startPort, connection.endPort, connectionId);
        
        // 3. 评估和刷新组容器
        console.log(`[RemoveConn] Evaluating groups for cards:`, startCardElement?.dataset.cardId, endCardElement?.dataset.cardId);
        if (startCardElement) {
            this.evaluateAndRefreshGroupForCard(startCardElement);
        }
        if (endCardElement && endCardElement !== startCardElement) {
            this.evaluateAndRefreshGroupForCard(endCardElement);
        }
        
        // 4. 更新所有（剩余的）连接线图形 - 这一步可能不再需要，因为我们只删除了一条
        // 但如果有其他副作用，或者为了保险起见，可以保留
        // this.updateConnections(); 
        // 或者如果SVG渲染有问题，可以尝试强制重绘SVG容器，但通常不需要
        console.log(`[RemoveConn] Finished removeSingleConnection for ${connectionId}`);
    }

    // 更新特定卡片相关的容器尺寸（用于卡片收起/展开时）
    updateContainerForCard(cardElement) {
        if (!cardElement) return;

        const cardId = cardElement.dataset.cardId;
        console.log(`[Group] Updating containers for card: ${cardId}`);

        // 新的简化逻辑：检查这个卡片是否有任何链式连接
        const hasChainConnections = this.chainConnections.has(cardId) ||
                                   Array.from(this.chainConnections.values()).includes(cardId);

        if (!hasChainConnections) {
            console.log(`[Group] Card ${cardId} has no chain connections, skipping container update`);
            return;
        }

        // 找到这个卡片所在链的头部
        let headCard = this.findChainHead(cardElement);
        if (!headCard) {
            console.log(`[Group] Could not find chain head for card: ${cardId}`);
            return;
        }

        // 获取完整的链
        const fullChain = this.getFullChainFrom(headCard);
        console.log(`[Group] Found chain from head ${headCard.dataset.cardId}:`, fullChain.map(c => c.dataset.cardId));
        if (fullChain.length > 1) {
            console.log(`[Group] Updating container for chain head: ${headCard.dataset.cardId}, chain length: ${fullChain.length}`);

            // 立即更新容器
            this.createOrUpdateGroupContainer(headCard, fullChain);
        } else {
            console.log(`[Group] Chain too short (${fullChain.length}), not updating container`);
        }
    }

    // 新增：找到链的头部卡片
    findChainHead(cardElement) {
        const visited = new Set();
        let current = cardElement;
        let limit = 0;

        // 向前追溯找到链的开始
        while (current && limit < 100 && !visited.has(current.dataset.cardId)) {
            visited.add(current.dataset.cardId);

            // 查找指向当前卡片的连接
            let foundPrevious = false;
            for (const [fromId, toId] of this.chainConnections.entries()) {
                if (toId === current.dataset.cardId) {
                    const prevCard = document.querySelector(`[data-card-id="${fromId}"]`);
                    if (prevCard) {
                        current = prevCard;
                        foundPrevious = true;
                        break;
                    }
                }
            }

            if (!foundPrevious) {
                break; // 找到了头部
            }
            limit++;
        }

        return current;
    }

    updateGroupContainersAfterConnectionChange(port1, port2) {
        // 这个函数需要遍历 this.groupContainers
        // 检查 port1 或 port2 对应的卡片是否是某个组的成员或头
        // 如果是，则需要重新评估该组：
        // 1. 获取该组当前所有的有效连接
        // 2. 重新运行一个类似 alignChainedTextCards 的逻辑来找到新的链成员
        // 3. 如果链依然存在且成员大于1，则调用 createOrUpdateGroupContainer 更新容器
        // 4. 如果链解体 (成员小于等于1)，则移除对应的容器 this.groupContainers.delete(headCardId); containerElement.remove();
        // 这是一个简化的描述，实际实现会更复杂
        console.warn("[Group] updateGroupContainersAfterConnectionChange needs full implementation.");
        // 简单的示例：如果一个卡片不再有任何链式连接，尝试移除其作为头部的容器
        const card1 = port1.closest('.paragraph-card');
        const card2 = port2.closest('.paragraph-card');

        if (card1) this.cleanupGroupContainer(card1.dataset.cardId);
        if (card2) this.cleanupGroupContainer(card2.dataset.cardId);
    }
    
    cleanupGroupContainer(cardIdToCheck) {
        // 如果 cardIdToCheck 是某个容器的 headCardId
        if (this.groupContainers.has(cardIdToCheck)) {
            // 检查这个链是否还存在且有效
            const headElement = document.querySelector(`[data-card-id="${cardIdToCheck}"]`);
            if (headElement) {
                const currentChain = this.getFullChainFrom(headElement); // 需要实现 getFullChainFrom
                if (currentChain.length <= 1) {
                    const containerData = this.groupContainers.get(cardIdToCheck);
                    if (containerData) {
                        containerData.containerElement.remove();
                        this.groupContainers.delete(cardIdToCheck);
                        console.log(`[Group] Removed container for orphaned head: ${cardIdToCheck}`);
                    }
                } else {
                    // 链仍然存在，可能需要更新 (例如，一个成员被移除了)
                    this.createOrUpdateGroupContainer(headElement, currentChain);
                }
            }
        }
        // 也可能 cardIdToCheck 是某个容器的子成员，其父容器也需要检查
        // ... 更复杂的逻辑 ...
    }
    
    getFullChainFrom(startCardElement) {
        // 类似于 alignChainedTextCards 中收集链卡片的逻辑
        const chain = [];
        let currentCard = startCardElement;
        let limit = 0;
        const visited = new Set();

        while (currentCard && limit < 100 && !visited.has(currentCard.dataset.cardId)) {
            visited.add(currentCard.dataset.cardId);
            chain.push(currentCard);
            const nextId = this.chainConnections.get(currentCard.dataset.cardId);
            if (nextId) {
                currentCard = document.querySelector(`[data-card-id="${nextId}"]`);
            } else {
                break;
            }
            limit++;
        }
        return chain;
    }

    // 新增：提供编辑模式切换的方法
    setEditingMode(isEditing) {
        // 设置状态
        this.isEditingTextCard = isEditing;
        console.log(`[Connection] Editing mode ${isEditing ? 'enabled' : 'disabled'}`);

        // 获取所有连线
        const allConnLines = document.querySelectorAll('.connection-line:not(.temp)');

        if (isEditing) {
            // 进入编辑模式时，给所有连线添加锁定状态，并恢复可见性
            allConnLines.forEach(line => {
                // 标记为编辑锁定状态
                line.classList.add('editing-locked');

                // 恢复可见性，无论当前状态如何
                if (line.style.opacity === '0' || parseFloat(line.style.opacity) === 0) {
                    const originalOpacity = line.getAttribute('data-original-opacity') || '1';
                    // 无过渡动画直接恢复
                    line.style.transition = 'none';
                    line.style.opacity = originalOpacity;
                    // 强制重绘让变更立即生效
                    void line.offsetHeight;
                }
            });

            // 触发一次连线位置更新，确保位置正确
            this.updateConnections();
        } else {
            // 退出编辑模式时，移除锁定状态，但不改变可见性
            allConnLines.forEach(line => {
                line.classList.remove('editing-locked');
            });
        }
    }

    // 为链式卡片生成新的组合ID
    generateChainId(chainCards) {
        if (!chainCards || chainCards.length === 0) {
            return null;
        }

        // 获取所有卡片的完整ID
        const componentIds = chainCards.map(card => card.dataset.cardId).filter(id => id && id.startsWith('text_card_'));

        // 如果没有有效的ID，返回null
        if (componentIds.length === 0) {
            return null;
        }

        // 使用层次化ID管理器生成组合ID
        let newChainId;
        if (window.hierarchicalIdManager) {
            const maxId = window.markdownHandler ? window.markdownHandler.maxTextCardId : 0;
            newChainId = window.hierarchicalIdManager.generateCombinedId(componentIds, maxId);

            // 更新markdownHandler的maxTextCardId以保持兼容性
            if (window.markdownHandler && newChainId) {
                const parsed = window.hierarchicalIdManager.parseId(newChainId);
                if (parsed.isValid && parsed.baseId) {
                    const baseIdNum = parseInt(parsed.baseId);
                    if (!isNaN(baseIdNum)) {
                        window.markdownHandler.maxTextCardId = Math.max(window.markdownHandler.maxTextCardId, baseIdNum);
                    }
                }
            }
        } else {
            // 回退到原有逻辑
            const cardIdNumbers = componentIds.map(id => id.replace('text_card_', ''));
            let newIdNumber = 0;
            if (window.markdownHandler && typeof window.markdownHandler.maxTextCardId === 'number') {
                window.markdownHandler.maxTextCardId++;
                newIdNumber = window.markdownHandler.maxTextCardId;
            } else {
                newIdNumber = Date.now() % 10000;
            }
            newChainId = `text_card_${newIdNumber}_(${cardIdNumbers.join(', ')})`;
        }

        console.log('[ChainID] Generated chain ID:', newChainId, 'for components:', componentIds);
        return newChainId;
    }
}