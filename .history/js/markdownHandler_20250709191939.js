import { showAlert, showConfirm } from './customDialogs.js';
import hierarchicalIdManager from './hierarchicalIdManager.js';

export class MarkdownHandler {
    constructor(containerElement) {
        this.container = containerElement;
        this.cards = [];
        this.currentZIndex = 1;  // 跟踪最高的 z-index
        this.importCount = 0;    // 添加导入计数器
        this.maxTextCardId = 0;  // 跟踪最大文本卡片ID
        this.setupDragAndDrop();

        // 初始化层次化ID管理器
        this.initializeHierarchicalIdManager();
    }

    // 初始化层次化ID管理器
    initializeHierarchicalIdManager() {
        // 等待DOM加载完成后初始化
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', () => {
                this.performHierarchicalIdInitialization();
            });
        } else {
            this.performHierarchicalIdInitialization();
        }
    }

    // 执行层次化ID初始化
    performHierarchicalIdInitialization() {
        const existingCards = this.container.querySelectorAll('.paragraph-card');
        hierarchicalIdManager.initializeFromExistingCards(Array.from(existingCards));

        // 更新maxTextCardId以保持兼容性
        this.maxTextCardId = hierarchicalIdManager.baseCounter;
        console.log('[MarkdownHandler] Hierarchical ID manager initialized with base counter:', this.maxTextCardId);
    }

    // 生成随机浅色
    generatePastelColor() {
        // 使用黄金角度（137.5度）来确保最大的色相差异
        const goldenAngle = 137.508; // (3 - Math.sqrt(5)) * 180
        
        // 初始化卡片计数器
        if (typeof this.cardCount === 'undefined') {
            this.cardCount = 0;
        }
        
        // 使用卡片计数器和黄金角度计算色相
        const hue = (this.cardCount * goldenAngle) % 360;
        this.cardCount++;

        // 使用正弦函数来让饱和度在一定范围内波动，增加视觉差异
        const saturationBase = 60; // 基础饱和度
        const saturationRange = 20; // 波动范围
        const saturation = saturationBase + Math.sin(this.cardCount * 0.5) * saturationRange;

        // 使用余弦函数来让亮度在一定范围内波动，但保持在较高区间
        const lightnessBase = 80; // 基础亮度
        const lightnessRange = 10; // 波动范围
        const lightness = lightnessBase + Math.cos(this.cardCount * 0.7) * lightnessRange;

        // 根据色相调整透明度，让暖色调略微不透明一些
        const isWarmColor = (hue >= 0 && hue <= 60) || (hue >= 300 && hue <= 360);
        const alpha = isWarmColor ? 0.35 : 0.25;

        return `hsla(${hue}, ${saturation}%, ${lightness}%, ${alpha})`;
    }

    // 处理文件导入
    async handleFileImport(file) {
        try {
            const content = await this.readFile(file);
            const paragraphs = this.splitIntoParagraphs(content);
            this.createCards(paragraphs);
        } catch (error) {
            console.error('文件处理错误:', error);
            showAlert('文件处理出错，请重试');
        }
    }

    // 读取文件内容
    readFile(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = (e) => resolve(e.target.result);
            reader.onerror = (e) => reject(e);
            reader.readAsText(file);
        });
    }

    // 将文本分割成段落
    splitIntoParagraphs(content) {
        return content.split(/\n\s*\n/).filter(p => p.trim());
    }

    // 创建段落卡片
    createCards(paragraphs) {
        // 检查是否已有卡片
        const existingCards = this.container.querySelectorAll('.paragraph-card');
        const isFirstImport = existingCards.length === 0;
        
        // 计算起始位置
        let startX = 10;  // 默认起始x坐标
        let startY = 10;  // 默认起始y坐标
        
        // 如果不是第一次导入，向右偏移
        if (!isFirstImport) {
            this.importCount++;  // 增加导入计数
            startX = Math.min(
                10 + (this.importCount * 100),  // 每次偏移100px
                this.container.clientWidth - 320   // 不超过容器右边界
            );
        }

        // 创建新卡片
        paragraphs.forEach((text, index) => {
            const card = this.createCard(text);
            card.style.left = `${startX}px`;
            card.style.top = `${startY + index * 160}px`;  // 160是卡片间的垂直间距
        });
    }

    // 创建单个卡片
    createCard(text = '', index = this.cards?.length || 0, color = null, parentCardId = null) {
        const card = document.createElement('div');
        card.className = 'paragraph-card';
        card.dataset.editable = 'false';  // 添加编辑状态标记

        // 根据是否有父卡片决定ID生成方式
        let cardId;
        if (parentCardId) {
            // 生成子卡片ID
            cardId = hierarchicalIdManager.generateChildId(parentCardId);
            console.log('[MarkdownHandler] Created child card with ID:', cardId, 'for parent:', parentCardId);
        } else {
            // 手动创建的卡片使用简单整数ID
            cardId = hierarchicalIdManager.generateManualId(this.maxTextCardId);
            // 更新maxTextCardId以保持兼容性
            const parsed = hierarchicalIdManager.parseId(cardId);
            if (parsed.isValid && parsed.type === 'simple') {
                this.maxTextCardId = Math.max(this.maxTextCardId, parseInt(parsed.baseId));
            }
            console.log('[MarkdownHandler] Created manual card with ID:', cardId);
        }

        card.dataset.cardId = cardId;
        
        // 如果没有提供颜色，则生成新的随机颜色
        if (!color) {
            color = this.generatePastelColor();
        }
        card.dataset.cardColor = color; // 存储颜色值
        card.style.backgroundColor = color;

        // 添加连接端口（左上角插座）
        const connectionPort = document.createElement('div');
        connectionPort.className = 'text-card-port';
        connectionPort.dataset.cardId = card.dataset.cardId;
        connectionPort.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
            <path d="M 512 256 C 512 114.615112 397.384888 0 256 0 C 114.615105 0 0 114.615112 0 256 C 0 397.384888 114.615105 512 256 512 C 397.384888 512 512 397.384888 512 256 Z M 40 256 C 40 136.706482 136.706497 40 256 40 C 375.293518 40 472 136.706482 472 256 C 472 375.293518 375.293518 472 256 472 C 136.706497 472 40 375.293518 40 256 Z M 255.27803 429.907074 C 159.728485 429.907074 82 352.171173 82 256.629089 C 82 161.086945 159.732193 83.354767 255.27803 83.354767 C 350.816406 83.354767 428.552307 161.086945 428.552307 256.629089 C 428.552307 352.174866 350.816406 429.907074 255.27803 429.907074 Z M 181.997467 230.213196 C 167.426392 230.213196 155.581589 242.061707 155.581589 256.629089 C 155.581589 271.196442 167.426392 283.044922 181.997467 283.044922 C 196.564819 283.044922 208.41333 271.196442 208.41333 256.629089 C 208.41333 242.061707 196.564819 230.213196 181.997467 230.213196 Z M 330.441895 230.213196 C 315.870789 230.213196 304.022308 242.061707 304.022308 256.629089 C 304.022308 271.196442 315.870789 283.044922 330.441895 283.044922 C 345.005524 283.044922 356.857788 271.196442 356.857788 256.629089 C 356.857788 242.061707 345.005524 230.213196 330.441895 230.213196 Z"/>
        </svg>`;
        card.appendChild(connectionPort);
        
        // 添加新的链接端口（左下角插头）
        const chainPort = document.createElement('div');
        chainPort.className = 'text-card-chain-port';
        chainPort.dataset.cardId = card.dataset.cardId;
        chainPort.dataset.portType = 'chain';  // 添加端口类型标记
        chainPort.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
            <path d="M 285.289001 471.220001 L 285.289001 512 L 226.710999 512 L 226.710999 471.220001 L 208.067993 471.220001 C 193.807007 471.220001 182.238998 459.653015 182.238998 445.391998 L 182.238998 369.692993 C 134.914001 348.251007 101.968002 300.639008 101.968002 245.307007 L 101.968002 188.338013 L 101.969002 188.338013 L 101.969002 121.496002 L 158.378006 121.496002 L 158.378006 13.533997 C 158.378006 6.059998 164.431 0 171.904999 0 L 193.526993 0 C 201.001007 0 207.054001 6.059998 207.052994 13.533997 L 207.052994 121.496002 L 304.945007 121.496002 L 304.945007 13.533997 C 304.945007 6.059998 311.005005 0 318.471985 0 L 340.10199 0 C 347.569 0 353.622009 6.059998 353.622009 13.533997 L 353.622009 121.496002 L 410.032013 121.496002 L 410.032013 203.458008 L 410.031006 203.458008 L 410.031006 245.307007 C 410.031006 300.639008 377.09201 348.252014 329.76001 369.692993 L 329.76001 445.391998 C 329.76001 459.653015 318.199005 471.220001 303.931 471.220001 L 285.289001 471.220001 Z"/>
        </svg>`;
        card.appendChild(chainPort);
        
        // 添加删除按钮
        const actions = document.createElement('div');
        actions.className = 'card-actions';
        const deleteBtn = document.createElement('button');
        deleteBtn.innerHTML = '×';
        deleteBtn.onclick = (e) => {
            e.stopPropagation();
            showConfirm('确定要删除这个卡片吗？').then((confirmed) => {
                if (confirmed) {
                    // 删除指向该卡片的连接
                    const cardId = card.dataset.cardId;

                    // 添加到回收站
                    if (window.recycleBinManager) {
                        window.recycleBinManager.addTextCard(cardId, {
                            content: card.dataset.lastContent || card.querySelector('.card-content').textContent,
                            color: card.dataset.cardColor || card.style.backgroundColor,
                            collapsed: card.dataset.collapsed || 'false'
                        });
                    }

                    if (window.connectionManager) {
                        // 关键修改：删除前先检查该卡片是否为某个背景容器的头部
                        const isHeadOfAnyGroup = window.connectionManager.groupContainers.has(cardId);
                        if (isHeadOfAnyGroup) {
                            console.log(`[CardDelete] Card ${cardId} is a head of a group, removing container directly`);
                            const containerData = window.connectionManager.groupContainers.get(cardId);
                            if (containerData && containerData.containerElement) {
                                containerData.containerElement.remove();
                            }
                            window.connectionManager.groupContainers.delete(cardId);
                        }
                        
                        // 删除蓝色插座的连接（包括来自提示词卡片和其他文本卡片的连接）
                        const textCardPort = card.querySelector('.text-card-port');
                        if (textCardPort) {
                            window.connectionManager.removePortConnection(textCardPort);
                        }
                        
                        // 删除紫色插头的连接（该卡片发起的链式连接）
                        const chainPort = card.querySelector('.text-card-chain-port');
                        if (chainPort) {
                            window.connectionManager.removePortConnection(chainPort);
                        }
                        
                        // 删除指向该卡片的所有连接
                        window.connectionManager.connections.forEach((connection, connectionId) => {
                            if (connection.endPort.closest('.paragraph-card')?.dataset.cardId === cardId) {
                                window.connectionManager.removePortConnection(connection.startPort);
                            }
                        });
                        
                        // 关键修改：检查该卡片是否属于其他链，强制刷新该链的头部
                        let isPartOfOtherChain = false;
                        const allCards = document.querySelectorAll('.paragraph-card');
                        for (const otherCard of allCards) {
                            if (otherCard === card) continue;
                            
                            if (window.connectionManager.chainConnections.get(otherCard.dataset.cardId) === cardId) {
                                isPartOfOtherChain = true;
                                // 找到了指向此卡片的链，强制刷新该链的头部
                                window.connectionManager.evaluateAndRefreshGroupForCard(otherCard);
                                // 特殊处理：可能需要更新连接
                                window.connectionManager.updateConnections();
                            }
                        }
                        
                        // 删除卡片后，强制检查所有链和容器
                        setTimeout(() => {
                            window.connectionManager.updateConnections();
                        }, 10);
                    }

                    // 记录删除操作
                    if (typeof window.logEditOperation === 'function') {
                        window.logEditOperation(
                            cardId,
                            'text',
                            'delete',
                            { content: card.dataset.lastContent || card.querySelector('.card-content').textContent },
                            null
                        );
                    }

                    card.remove();
                    this.cards = this.cards.filter(c => c !== card);
                }
            });
        };
        actions.appendChild(deleteBtn);
        card.appendChild(actions);
        
        // 添加内容区域
        const content = document.createElement('div');
        content.className = 'card-content';
        content.contentEditable = 'false';

        // 使用Markdown渲染器渲染内容
        if (window.markdownRenderer) {
            window.markdownRenderer.renderToTextCard(text, content);
        } else {
            content.textContent = text;
        }
        
        // 设置初始lastContent，这是关键修复
        card.dataset.lastContent = text;
        
        // 双击启用编辑
        content.addEventListener('dblclick', (e) => {
            e.stopPropagation();
            
            // 1. 立即阻止任何连线隐藏
            if (window.connectionManager) {
                // 先手动使所有连线可见
                document.querySelectorAll('.connection-line:not(.temp)').forEach(line => {
                    if (line.style.opacity === '0' || parseFloat(line.style.opacity) === 0) {
                        // 恢复任何隐藏的连线
                        const originalOpacity = line.getAttribute('data-original-opacity') || '1';
                        line.style.opacity = originalOpacity;
                    }
                });
                
                // 再设置编辑模式标志
                window.connectionManager.setEditingMode(true);
                
                // 再次立即调用更新
                window.connectionManager.updateConnections();
            }
            
            // 2. 进入编辑模式时保持渲染效果，不需要转换为原始文本
            // 用户可以直接编辑渲染后的内容

            // 3. 设置编辑状态
            content.contentEditable = 'true';
            card.dataset.editable = 'true';
            card.style.cursor = 'text';
            content.focus();

            // 4. 添加实时渲染功能
            let renderTimeout;
            const handleInput = () => {
                clearTimeout(renderTimeout);
                renderTimeout = setTimeout(() => {
                    const currentText = content.innerText;
                    if (window.markdownRenderer) {
                        // 临时保存光标位置
                        const selection = window.getSelection();
                        const range = selection.rangeCount > 0 ? selection.getRangeAt(0) : null;
                        const cursorOffset = range ? range.startOffset : 0;
                        const cursorNode = range ? range.startContainer : null;

                        // 重新渲染
                        window.markdownRenderer.renderToTextCard(currentText, content);

                        // 尝试恢复光标位置（简单实现）
                        try {
                            if (cursorNode && content.contains(cursorNode)) {
                                const newRange = document.createRange();
                                newRange.setStart(cursorNode, Math.min(cursorOffset, cursorNode.textContent.length));
                                newRange.collapse(true);
                                selection.removeAllRanges();
                                selection.addRange(newRange);
                            }
                        } catch (e) {
                            // 如果恢复光标失败，将光标放到末尾
                            const newRange = document.createRange();
                            newRange.selectNodeContents(content);
                            newRange.collapse(false);
                            selection.removeAllRanges();
                            selection.addRange(newRange);
                        }
                    }
                }, 300); // 300ms延迟，避免频繁渲染
            };

            content.addEventListener('input', handleInput);

            // 5. 确保连线状态稳定
            if (window.connectionManager) {
                // 延迟额外检查一次，确保连线可见
                setTimeout(() => {
                    window.connectionManager.updateConnections();
                }, 10);
            }
        });
        
        // 失去焦点时保存
        content.addEventListener('blur', () => {
            // 检查内容是否发生变化 - 使用innerText保持换行符
            const newContent = content.innerText;
            // 使用已存储的lastContent，这里应该总是有值
            const oldContent = card.dataset.lastContent || '';
            const contentChanged = newContent !== oldContent;
            
            content.contentEditable = 'false';
            card.dataset.editable = 'false';
            card.style.cursor = 'move';
            
            // 如果内容有变化，记录编辑操作
            if (contentChanged && typeof window.logEditOperation === 'function') {
                window.logEditOperation(
                    card.dataset.cardId,
                    'text',
                    'edit',
                    { content: oldContent },
                    { content: newContent }
                );
            }
            
            // 更新存储的最后内容
            card.dataset.lastContent = newContent;

            // 重新应用Markdown渲染
            if (window.markdownRenderer) {
                window.markdownRenderer.renderToTextCard(newContent, content);
            }

            // 如果内容发生变化，更新容器尺寸（用于组合卡片）
            if (contentChanged && window.connectionManager) {
                console.log(`[MarkdownHandler] Content changed for card: ${card.dataset.cardId}, updating container`);
                setTimeout(() => {
                    window.connectionManager.updateContainerForCard(card);
                }, 100); // 等待渲染完成
            }

            // 编辑结束后的处理
            if (window.connectionManager) {
                // 先更新连接位置确保正确
                window.connectionManager.updateConnections();
                
                // 再延迟关闭编辑模式
                setTimeout(() => {
                    window.connectionManager.setEditingMode(false);
                    // 再次更新确保所有连线正确显示
                    window.connectionManager.updateConnections();
                }, 50);
            }
        });
        
        // 按下回车时保存（避免换行）
        content.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                content.blur();
                // 无需额外处理连线，因为会触发上面的 blur 事件
            }
        });
        
        card.appendChild(content);

        // 添加收起/展开按钮
        const collapseToggle = document.createElement('button');
        collapseToggle.className = 'collapse-toggle';
        collapseToggle.innerHTML = '<div class="triangle up"></div>';
        collapseToggle.title = '收起卡片';

        // 收起/展开功能
        collapseToggle.addEventListener('click', (e) => {
            e.stopPropagation();
            this.toggleCardCollapse(card);
        });

        card.appendChild(collapseToggle);

        card.style.position = 'absolute';
        // 位置将由 createCards 方法设置
        card.style.zIndex = this.currentZIndex++;
        
        // 添加右键菜单更改颜色功能
        card.addEventListener('contextmenu', (e) => {
            e.preventDefault();
            this.showColorPicker(e, card);
        });
        
        this.cards.push(card);
        this.container.appendChild(card);

        // 记录创建操作
        if (typeof window.logEditOperation === 'function') {
            window.logEditOperation(
                card.dataset.cardId,
                'text',
                'create',
                null,
                { content: text }
            );
        }
        
        return card;
    }

    // 恢复卡片（从回收站恢复）
    restoreCard(cardId, content, color, collapsed = 'false') {
        // 检查ID是否已存在
        const existingCard = this.container.querySelector(`[data-card-id="${cardId}"]`);
        if (existingCard) {
            console.warn(`[MarkdownHandler] Card with ID ${cardId} already exists, cannot restore`);
            return null;
        }

        // 创建新卡片但使用原始ID
        const card = document.createElement('div');
        card.className = 'paragraph-card';
        card.dataset.editable = 'false';
        card.dataset.cardId = cardId;

        // 设置颜色
        if (color) {
            card.dataset.cardColor = color;
            card.style.backgroundColor = color;
        } else {
            const newColor = this.generatePastelColor();
            card.dataset.cardColor = newColor;
            card.style.backgroundColor = newColor;
        }

        // 设置位置（在右上角）
        card.style.position = 'absolute';
        card.style.left = '20px';
        card.style.top = '20px';
        card.style.zIndex = ++this.currentZIndex;

        // 添加连接端口（左上角插座）
        const connectionPort = document.createElement('div');
        connectionPort.className = 'text-card-port';
        connectionPort.dataset.cardId = cardId;
        connectionPort.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
            <path d="M 512 256 C 512 114.615112 397.384888 0 256 0 C 114.615105 0 0 114.615112 0 256 C 0 397.384888 114.615105 512 256 512 C 397.384888 512 512 397.384888 512 256 Z M 40 256 C 40 136.706482 136.706497 40 256 40 C 375.293518 40 472 136.706482 472 256 C 472 375.293518 375.293518 472 256 472 C 136.706497 472 40 375.293518 40 256 Z M 255.27803 429.907074 C 159.728485 429.907074 82 352.171173 82 256.629089 C 82 161.086945 159.732193 83.354767 255.27803 83.354767 C 350.816406 83.354767 428.552307 161.086945 428.552307 256.629089 C 428.552307 352.174866 350.816406 429.907074 255.27803 429.907074 Z M 181.997467 230.213196 C 167.426392 230.213196 155.581589 242.061707 155.581589 256.629089 C 155.581589 271.196442 167.426392 283.044922 181.997467 283.044922 C 196.564819 283.044922 208.41333 271.196442 208.41333 256.629089 C 208.41333 242.061707 196.564819 230.213196 181.997467 230.213196 Z M 330.441895 230.213196 C 315.870789 230.213196 304.022308 242.061707 304.022308 256.629089 C 304.022308 271.196442 315.870789 283.044922 330.441895 283.044922 C 345.005524 283.044922 356.857788 271.196442 356.857788 256.629089 C 356.857788 242.061707 345.005524 230.213196 330.441895 230.213196 Z"/>
        </svg>`;
        card.appendChild(connectionPort);

        // 添加链式端口（左下角插头）
        const chainPort = document.createElement('div');
        chainPort.className = 'text-card-chain-port';
        chainPort.dataset.cardId = cardId;
        chainPort.dataset.portType = 'chain';  // 添加端口类型标记
        chainPort.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
            <path d="M 285.289001 471.220001 L 285.289001 512 L 226.710999 512 L 226.710999 471.220001 L 208.067993 471.220001 C 193.807007 471.220001 182.238998 459.653015 182.238998 445.391998 L 182.238998 369.692993 C 134.914001 348.251007 101.968002 300.639008 101.968002 245.307007 L 101.968002 188.338013 L 101.969002 188.338013 L 101.969002 121.496002 L 158.378006 121.496002 L 158.378006 13.533997 C 158.378006 6.059998 164.431 0 171.904999 0 L 193.526993 0 C 201.001007 0 207.054001 6.059998 207.052994 13.533997 L 207.052994 121.496002 L 304.945007 121.496002 L 304.945007 13.533997 C 304.945007 6.059998 311.005005 0 318.471985 0 L 340.10199 0 C 347.569 0 353.622009 6.059998 353.622009 13.533997 L 353.622009 121.496002 L 410.032013 121.496002 L 410.032013 203.458008 L 410.031006 203.458008 L 410.031006 245.307007 C 410.031006 300.639008 377.09201 348.252014 329.76001 369.692993 L 329.76001 445.391998 C 329.76001 459.653015 318.199005 471.220001 303.931 471.220001 L 285.289001 471.220001 Z"/>
        </svg>`;
        card.appendChild(chainPort);

        // 添加删除按钮（简化版）
        const actions = document.createElement('div');
        actions.className = 'card-actions';
        const deleteBtn = document.createElement('button');
        deleteBtn.innerHTML = '×';
        deleteBtn.onclick = (e) => {
            e.stopPropagation();
            showConfirm('确定要删除这个卡片吗？').then((confirmed) => {
                if (confirmed) {
                    // 添加到回收站
                    if (window.recycleBinManager) {
                        window.recycleBinManager.addTextCard(cardId, {
                            content: card.dataset.lastContent || card.querySelector('.card-content').textContent,
                            color: card.dataset.cardColor || card.style.backgroundColor,
                            collapsed: card.dataset.collapsed || 'false'
                        });
                    }

                    // 删除连接
                    if (window.connectionManager) {
                        const textCardPort = card.querySelector('.text-card-port');
                        if (textCardPort) {
                            window.connectionManager.removePortConnection(textCardPort);
                        }

                        const chainPort = card.querySelector('.text-card-chain-port');
                        if (chainPort) {
                            window.connectionManager.removePortConnection(chainPort);
                        }

                        setTimeout(() => {
                            window.connectionManager.updateConnections();
                        }, 10);
                    }

                    // 记录删除操作
                    if (typeof window.logEditOperation === 'function') {
                        window.logEditOperation(
                            cardId,
                            'text',
                            'delete',
                            { content: card.dataset.lastContent || card.querySelector('.card-content').textContent },
                            null
                        );
                    }

                    card.remove();
                    this.cards = this.cards.filter(c => c !== card);
                }
            });
        };
        actions.appendChild(deleteBtn);
        card.appendChild(actions);

        // 添加内容区域
        const contentDiv = document.createElement('div');
        contentDiv.className = 'card-content';
        contentDiv.contentEditable = 'false';

        // 使用Markdown渲染器渲染内容
        if (window.markdownRenderer) {
            window.markdownRenderer.renderToTextCard(content, contentDiv);
        } else {
            contentDiv.textContent = content;
        }

        card.appendChild(contentDiv);

        // 添加收起/展开按钮
        const collapseToggle = document.createElement('button');
        collapseToggle.className = 'collapse-toggle';
        collapseToggle.innerHTML = '<div class="triangle up"></div>';
        collapseToggle.title = '收起卡片';

        // 收起/展开功能
        collapseToggle.addEventListener('click', (e) => {
            e.stopPropagation();
            this.toggleCardCollapse(card);
        });

        card.appendChild(collapseToggle);

        // 设置初始lastContent和collapsed状态
        card.dataset.lastContent = content;
        card.dataset.collapsed = collapsed;

        // 添加双击编辑功能（简化版）
        contentDiv.addEventListener('dblclick', (e) => {
            e.stopPropagation();
            if (window.connectionManager) {
                window.connectionManager.setEditingMode(true);
                window.connectionManager.updateConnections();
            }

            // 进入编辑模式时保持渲染效果，用户可以直接编辑渲染后的内容

            card.dataset.editable = 'true';
            contentDiv.contentEditable = 'true';
            contentDiv.focus();

            // 选中所有文本
            const range = document.createRange();
            range.selectNodeContents(contentDiv);
            const selection = window.getSelection();
            selection.removeAllRanges();
            selection.addRange(range);

            // 添加实时渲染功能
            let renderTimeout;
            const handleInput = () => {
                clearTimeout(renderTimeout);
                renderTimeout = setTimeout(() => {
                    const currentText = contentDiv.innerText;
                    if (window.markdownRenderer) {
                        // 临时保存光标位置
                        const selection = window.getSelection();
                        const range = selection.rangeCount > 0 ? selection.getRangeAt(0) : null;
                        const cursorOffset = range ? range.startOffset : 0;
                        const cursorNode = range ? range.startContainer : null;

                        // 重新渲染
                        window.markdownRenderer.renderToTextCard(currentText, contentDiv);

                        // 尝试恢复光标位置（简单实现）
                        try {
                            if (cursorNode && contentDiv.contains(cursorNode)) {
                                const newRange = document.createRange();
                                newRange.setStart(cursorNode, Math.min(cursorOffset, cursorNode.textContent.length));
                                newRange.collapse(true);
                                selection.removeAllRanges();
                                selection.addRange(newRange);
                            }
                        } catch (e) {
                            // 如果恢复光标失败，将光标放到末尾
                            const newRange = document.createRange();
                            newRange.selectNodeContents(contentDiv);
                            newRange.collapse(false);
                            selection.removeAllRanges();
                            selection.addRange(newRange);
                        }
                    }
                }, 300); // 300ms延迟，避免频繁渲染
            };

            contentDiv.addEventListener('input', handleInput);
        });

        // 添加失焦事件
        contentDiv.addEventListener('blur', () => {
            // 检查内容是否发生变化 - 使用innerText保持换行符
            const newContent = contentDiv.innerText;
            const oldContent = card.dataset.lastContent || '';
            const contentChanged = newContent !== oldContent;

            card.dataset.editable = 'false';
            contentDiv.contentEditable = 'false';

            // 如果内容有变化，记录编辑操作
            if (contentChanged && typeof window.logEditOperation === 'function') {
                window.logEditOperation(
                    card.dataset.cardId,
                    'text',
                    'edit',
                    { content: oldContent },
                    { content: newContent }
                );
            }

            // 更新存储的最后内容
            card.dataset.lastContent = newContent;

            // 重新应用Markdown渲染
            if (window.markdownRenderer) {
                window.markdownRenderer.renderToTextCard(newContent, contentDiv);
            }

            if (window.connectionManager) {
                window.connectionManager.setEditingMode(false);
                setTimeout(() => {
                    window.connectionManager.updateConnections();
                }, 100);
            }
        });

        // 添加到容器和数组
        this.container.appendChild(card);
        this.cards.push(card);

        // 恢复收起/展开状态（如果之前有保存的状态）
        if (card.dataset.collapsed === 'true') {
            card.classList.add('collapsed');
            const collapseToggle = card.querySelector('.collapse-toggle');
            const triangleIcon = collapseToggle.querySelector('.triangle');
            triangleIcon.className = 'triangle down';
            collapseToggle.title = '展开卡片';
        }

        // 设置拖拽功能（恢复的卡片会自动继承拖拽功能）
        // 因为setupDragAndDrop()已经为整个容器设置了事件监听器

        // 记录恢复操作
        if (typeof window.logEditOperation === 'function') {
            window.logEditOperation(
                cardId,
                'text',
                'restore',
                null,
                { content: content }
            );
        }

        console.log(`[MarkdownHandler] Restored text card: ${cardId}`);
        return card;
    }

    // 切换卡片收起/展开状态
    toggleCardCollapse(card) {
        const isCollapsed = card.classList.contains('collapsed');
        const collapseToggle = card.querySelector('.collapse-toggle');
        const triangleIcon = collapseToggle.querySelector('.triangle');

        console.log(`[MarkdownHandler] Toggling card ${card.dataset.cardId} from ${isCollapsed ? 'collapsed' : 'expanded'} to ${isCollapsed ? 'expanded' : 'collapsed'}`);
        console.log(`[MarkdownHandler] Card current size before toggle: ${card.offsetWidth}x${card.offsetHeight}`);

        if (isCollapsed) {
            // 展开卡片
            card.classList.remove('collapsed');
            triangleIcon.className = 'triangle up';
            collapseToggle.title = '收起卡片';

            // 记录状态
            card.dataset.collapsed = 'false';
        } else {
            // 收起卡片
            card.classList.add('collapsed');
            triangleIcon.className = 'triangle down';
            collapseToggle.title = '展开卡片';

            // 记录状态
            card.dataset.collapsed = 'true';
        }

        console.log(`[MarkdownHandler] Card size immediately after toggle: ${card.offsetWidth}x${card.offsetHeight}`);
        console.log(`[MarkdownHandler] Card classes after toggle: ${card.className}`);

        // [AI FIX]: 移除了此处整个 `if (window.connectionManager)` 代码块。
        // 这段代码包含了基于 setTimeout 的冗余更新逻辑，它与
        // js/connectionManager.js 中的 ResizeObserver 发生冲突。
        // ResizeObserver 会更可靠地处理卡片尺寸变化后的所有更新。

        console.log(`[MarkdownHandler] Card ${card.dataset.cardId} ${isCollapsed ? 'expanded' : 'collapsed'}`);
    }

    // 显示颜色选择器
    showColorPicker(event, card) {
        // 移除已存在的颜色选择器
        const existingPicker = document.getElementById('context-color-picker');
        if (existingPicker) {
            existingPicker.remove();
        }

        const colorPickerContainer = document.createElement('div');
        colorPickerContainer.id = 'context-color-picker';
        colorPickerContainer.style.position = 'absolute';
        colorPickerContainer.style.left = `${event.clientX}px`;
        colorPickerContainer.style.top = `${event.clientY}px`;
        colorPickerContainer.style.zIndex = '10000'; // 确保在最上层
        colorPickerContainer.style.background = 'white';
        colorPickerContainer.style.border = '1px solid #ccc';
        colorPickerContainer.style.padding = '10px';
        colorPickerContainer.style.boxShadow = '2px 2px 5px rgba(0,0,0,0.2)';

        const title = document.createElement('div');
        title.textContent = '选择卡片颜色:';
        title.style.marginBottom = '8px';
        colorPickerContainer.appendChild(title);

        const colorInput = document.createElement('input');
        colorInput.type = 'color';
        colorInput.value = this.rgbToHex(card.style.backgroundColor) || '#ffffff'; // 默认为白色

        colorInput.addEventListener('input', (e) => {
            const newColor = e.target.value;
            const newHslaColor = this.hexToHslaWithOriginalAlpha(newColor, card.dataset.cardColor);
            card.style.backgroundColor = newHslaColor;
            card.dataset.cardColor = newHslaColor;
        });
        
        colorInput.addEventListener('change', (e) => { // 当颜色最终确定时移除选择器
            colorPickerContainer.remove();
        });

        colorPickerContainer.appendChild(colorInput);
        document.body.appendChild(colorPickerContainer);

        // 点击外部关闭颜色选择器
        const clickOutsideHandler = (clickEvent) => {
            if (!colorPickerContainer.contains(clickEvent.target)) {
                colorPickerContainer.remove();
                document.removeEventListener('click', clickOutsideHandler, true);
            }
        };
        // 使用 true 捕获阶段，防止事件被其他元素阻止
        document.addEventListener('click', clickOutsideHandler, true);
        
        // 停止事件冒泡，防止触发外部关闭处理
        colorPickerContainer.addEventListener('click', (e) => {
            e.stopPropagation();
        });
    }

    // 将 RGB 或 RGBA 颜色字符串转换为十六进制颜色
    rgbToHex(rgbString) {
        if (!rgbString || typeof rgbString !== 'string') return '#ffffff'; // 默认返回白色

        const match = rgbString.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)$/);
        if (!match) return rgbString; // 如果不是有效的rgb/rgba格式，直接返回原值

        const r = parseInt(match[1]);
        const g = parseInt(match[2]);
        const b = parseInt(match[3]);

        return "#" + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1).toUpperCase();
    }

    // 将十六进制颜色转换为 HSLA，并保留原始的 alpha 值
    hexToHslaWithOriginalAlpha(hex, originalHsla) {
        let r = 0, g = 0, b = 0;
        if (hex.length === 4) {
            r = "0x" + hex[1] + hex[1];
            g = "0x" + hex[2] + hex[2];
            b = "0x" + hex[3] + hex[3];
        } else if (hex.length === 7) {
            r = "0x" + hex[1] + hex[2];
            g = "0x" + hex[3] + hex[4];
            b = "0x" + hex[5] + hex[6];
        }
        r = +r / 255;
        g = +g / 255;
        b = +b / 255;

        const cmin = Math.min(r, g, b),
              cmax = Math.max(r, g, b),
              delta = cmax - cmin;
        let h = 0, s = 0, l = 0;

        if (delta === 0) h = 0;
        else if (cmax === r) h = ((g - b) / delta) % 6;
        else if (cmax === g) h = (b - r) / delta + 2;
        else h = (r - g) / delta + 4;

        h = Math.round(h * 60);
        if (h < 0) h += 360;

        l = (cmax + cmin) / 2;
        s = delta === 0 ? 0 : delta / (1 - Math.abs(2 * l - 1));
        s = +(s * 100).toFixed(1);
        l = +(l * 100).toFixed(1);

        let alpha = 0.3; // 默认 alpha
        if (originalHsla && typeof originalHsla === 'string') {
            const alphaMatch = originalHsla.match(/hsla\([^,]+,\s*[^,]+%,\s*[^,]+%,\s*([\d.]+)\)/);
            if (alphaMatch && alphaMatch[1]) {
                alpha = parseFloat(alphaMatch[1]);
            }
        }
        return `hsla(${h},${s}%,${l}%,${alpha})`;
    }

    // 设置拖拽功能
    setupDragAndDrop() {
        let draggedCard = null;
        let initialMouseX = 0;
        let initialMouseY = 0;
        let initialCardX = 0;
        let initialCardY = 0;

        // 鼠标按下时
        const mouseDown = (e) => {
            // 如果点击的是链接端口或调整大小的区域，不启动卡片拖拽
            if (e.target.closest('.text-card-chain-port') || 
                (e.target.classList.contains('paragraph-card') && e.offsetX >= e.target.clientWidth - 20 && e.offsetY >= e.target.clientHeight - 20)) {
                return;
            }

            const card = e.target.closest('.paragraph-card');
            if (!card || card.dataset.editable === 'true') return;  // 编辑状态下不允许拖拽

            // --- 新增：检查卡片是否属于一个组，如果是，则重定向拖动到组容器 ---
            if (window.connectionManager && typeof window.connectionManager.getFullChainFrom === 'function' && window.connectionManager.groupContainers) {
                const clickedCardId = card.dataset.cardId;
                let headOfChainId = clickedCardId;
                
                // 1. 找到这张卡片所在链的头部ID
                let iterations = 0;
                const maxIter = 100; 
                let visitedToFindHead = new Set(); // 防止在链数据不一致时的死循环

                while(iterations < maxIter) {
                    iterations++;
                    let foundEarlierInChain = false;
                    if (window.connectionManager.chainConnections && typeof window.connectionManager.chainConnections.entries === 'function') {
                        for (const [prevId, nextId] of window.connectionManager.chainConnections.entries()) {
                            if (nextId === headOfChainId && !visitedToFindHead.has(prevId)) {
                                headOfChainId = prevId;
                                visitedToFindHead.add(headOfChainId);
                                foundEarlierInChain = true;
                                break;
                            }
                        }
                    }
                    if (!foundEarlierInChain) break;
                }

                // 2. 检查这个链是否构成一个有效的组（长度大于1）
                const headElementOfThisChain = document.querySelector(`[data-card-id="${headOfChainId}"]`);
                let isPartOfActiveGroup = false;
                if (headElementOfThisChain) {
                    const chainArray = window.connectionManager.getFullChainFrom(headElementOfThisChain);
                    if (chainArray.length > 1) {
                        // 并且这个头部确实有一个关联的组容器
                        if (window.connectionManager.groupContainers.has(headOfChainId)) {
                           isPartOfActiveGroup = true;
                        }
                    }
                }

                if (isPartOfActiveGroup) {
                    const groupData = window.connectionManager.groupContainers.get(headOfChainId);
                    if (groupData && groupData.containerElement) {
                        const groupContainerElement = groupData.containerElement;
                        console.log(`[MDHandler DND] Card ${clickedCardId} is in group ${headOfChainId}. Redirecting drag to container.`);
                        
                        // 创建并派发一个新的 mousedown 事件到组容器上
                        // 这会触发 ConnectionManager 中的 makeGroupDraggable
                        const syntheticMouseDownEvent = new MouseEvent('mousedown', {
                            bubbles: true,
                            cancelable: true,
                            clientX: e.clientX, // 使用原始事件的坐标
                            clientY: e.clientY,
                            view: window
                        });
                        groupContainerElement.dispatchEvent(syntheticMouseDownEvent);
                        
                        // 阻止此处的默认单卡片拖动行为
                        e.preventDefault();
                        e.stopPropagation();
                        return; // 退出 mouseDown，不执行后续的单卡片拖动逻辑
                    }
                }
            }
            // --- 新增逻辑结束 ---

            // 如果没有被重定向，则执行正常的单卡片拖动逻辑
            draggedCard = card;
            draggedCard.style.transition = 'none';
            
            // 记录初始状态
            initialMouseX = e.clientX;
            initialMouseY = e.clientY;
            initialCardX = parseInt(card.style.left) || 0;
            initialCardY = parseInt(card.style.top) || 0;
            
            // 提升卡片层级
            this.currentZIndex++;
            card.style.zIndex = this.currentZIndex;
            
            // 阻止默认事件和冒泡 (针对单卡片拖动)
            e.preventDefault();
            e.stopPropagation();
        };

        // 鼠标移动时
        const mouseMove = (e) => {
            if (!draggedCard) return; // 如果拖动的是组容器，draggedCard 在此应为 null
            e.preventDefault();

            // 计算鼠标移动的距离
            const deltaX = e.clientX - initialMouseX;
            const deltaY = e.clientY - initialMouseY;

            // 直接设置新位置
            draggedCard.style.left = `${initialCardX + deltaX}px`;
            draggedCard.style.top = `${initialCardY + deltaY}px`;

            // 更新连接线 (仅在拖动单个卡片时由 MarkdownHandler 更新)
            if (window.connectionManager) {
                window.connectionManager.updateConnections();
            }
        };

        // 鼠标松开时
        const mouseUp = () => {
            if (draggedCard) { // 如果拖动的是组容器，draggedCard 在此应为 null
                // ... (原有单卡片拖动释放逻辑) ...
                const containerRect = this.container.getBoundingClientRect();
                const cardRect = draggedCard.getBoundingClientRect();
                let newX = parseInt(draggedCard.style.left) || 0;
                let newY = parseInt(draggedCard.style.top) || 0;
                if (newX < 0) newX = 0;
                if (newY < 0) newY = 0;
                // 检查右边和下边范围，确保卡片在容器内 (可选，但推荐)
                // if (newX + cardRect.width > containerRect.width) newX = containerRect.width - cardRect.width;
                // if (newY + cardRect.height > containerRect.height) newY = containerRect.height - cardRect.height;

                draggedCard.style.left = `${newX}px`;
                draggedCard.style.top = `${newY}px`;
                draggedCard.style.transition = ''; // 恢复过渡
                draggedCard = null;
            }
        };

        // 添加事件监听
        this.container.addEventListener('mousedown', mouseDown, { passive: false });
        document.addEventListener('mousemove', mouseMove, { passive: false });
        document.addEventListener('mouseup', mouseUp);
    }

    // 获取当前排序后的文本
    getCurrentText() {
        return [...this.container.querySelectorAll('.paragraph-card')]
            .map(card => card.textContent)
            .join('\n\n');
    }

    // 添加新卡片
    addNewCard(e) {
        const newCard = this.createCard('', this.cards.length);
        
        // 获取容器的位置信息
        const containerRect = this.container.getBoundingClientRect();
        
        // 计算鼠标相对于容器的位置
        const relativeX = e.clientX - containerRect.left;
        const relativeY = e.clientY - containerRect.top;
        
        // 设置新卡片位置，稍微偏移一点，避免完全遮盖按钮
        newCard.style.left = `${relativeX - 150}px`;  // 向左偏移卡片宽度的一半
        newCard.style.top = `${relativeY - 75}px`;   // 向上偏移卡片高度的一半
        
        // 确保新卡片在视图内
        const maxX = containerRect.width - 300;  // 卡片宽度
        const maxY = containerRect.height - 150; // 卡片高度
        
        newCard.style.left = `${Math.max(0, Math.min(parseInt(newCard.style.left), maxX))}px`;
        newCard.style.top = `${Math.max(0, Math.min(parseInt(newCard.style.top), maxY))}px`;
    }

    // 初始化事件监听
    init() {
        // 添加新建卡片按钮事件
        const addButton = document.getElementById('add-paragraph');
        if (addButton) {
            addButton.addEventListener('click', (e) => this.addNewCard(e));
        }
    }
} 








