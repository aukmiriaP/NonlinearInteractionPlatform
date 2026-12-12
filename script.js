import { showAlert, showConfirm } from './js/customDialogs.js';
import { PromptCardManager } from './js/promptCard.js';
import { MarkdownHandler } from './js/markdownHandler.js';
import { ConnectionManager } from './js/connectionManager.js';
import { initializeCardManagement } from './js/promptCard.js';
import hierarchicalIdManager from './js/hierarchicalIdManager.js';
import './js/recycleBin.js'; // 引入回收站功能
import { markdownRenderer } from './js/markdownRenderer.js';


// Ollama配置
const OLLAMA_BASE_URL = 'http://localhost:11434'; //可在此处修改端口

// 模型配置
const MODEL_CONFIG = {
    DEEPSEEK: {
        BASE_URL: 'https://api.deepseek.com/v1',
        MODELS: {
            V3: 'deepseek-chat',
            R1: 'deepseek-reasoner'
        }
    }
};

// 检测是否为开发模式
const isDevelopment = window.location.hostname === '127.0.0.1';
const isLocalHost = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';

const CUSTOM_MODEL_STORAGE_KEY = 'nonlinear_custom_model_config';

const DEFAULT_CONFIG = {
    TONGYI_API_KEY: '',
    DEEPSEEK_API_KEY: '',
    CUSTOM_MODEL: {
        BASE_URL: '',
        API_KEY: '',
        MODEL: ''
    },
    SYSTEM_MESSAGE: {
        role: 'system',
        content: '你是一个专业的文字编辑，熟知中国的出版规范，精通编校质量标准。同时，对于任何请求，你都会直接给出结果，不会做过多的解释。'
    }
};

function isConfiguredKey(key, placeholder) {
    return Boolean(key && typeof key === 'string' && key.trim() && key.trim() !== placeholder);
}

function loadSavedCustomModel() {
    try {
        const raw = localStorage.getItem(CUSTOM_MODEL_STORAGE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (parsed && (parsed.BASE_URL || parsed.API_KEY || parsed.MODEL)) {
            return {
                BASE_URL: (parsed.BASE_URL || '').trim(),
                API_KEY: (parsed.API_KEY || '').trim(),
                MODEL: (parsed.MODEL || '').trim()
            };
        }
    } catch (error) {
        console.warn('读取本地自定义模型配置失败:', error);
    }
    return null;
}

const savedCustomModel = loadSavedCustomModel();

// 更新配置（优先使用浏览器本地保存的自定义模型，本地运行时兼容读取 config.js）
const API_CONFIG = {
    TONGYI_API_KEY: DEFAULT_CONFIG.TONGYI_API_KEY,
    API_URL: isDevelopment ? null : 'http://localhost:3000/api/chat',
    DEEPSEEK_API_KEY: DEFAULT_CONFIG.DEEPSEEK_API_KEY,
    CUSTOM_MODEL: savedCustomModel || { ...DEFAULT_CONFIG.CUSTOM_MODEL },
    SYSTEM_MESSAGE: { ...DEFAULT_CONFIG.SYSTEM_MESSAGE }
};

if (isLocalHost) {
    import('./config.js')
        .then(({ CONFIG }) => {
            if (!CONFIG) return;
            if (CONFIG.TONGYI_API_KEY) API_CONFIG.TONGYI_API_KEY = CONFIG.TONGYI_API_KEY;
            if (CONFIG.DEEPSEEK_API_KEY) API_CONFIG.DEEPSEEK_API_KEY = CONFIG.DEEPSEEK_API_KEY;
            if (CONFIG.SYSTEM_MESSAGE) API_CONFIG.SYSTEM_MESSAGE = CONFIG.SYSTEM_MESSAGE;
            if (!savedCustomModel && CONFIG.CUSTOM_MODEL) {
                API_CONFIG.CUSTOM_MODEL = CONFIG.CUSTOM_MODEL;
            }
        })
        .catch(() => {
            // 本地未创建 config.js 时保持默认空配置，可通过页面「自定义」模型弹窗填写
        });
}

// DOM 元素
const promptCards = document.querySelectorAll('.prompt-card');
const submitButton = document.getElementById('submit-prompt');
const promptOutput = document.getElementById('prompt-output');
const cardContainer = document.querySelector('.prompt-cards');
const paragraphContainer = document.getElementById('paragraph-cards');

// 初始化管理器
const cardManager = new PromptCardManager(cardContainer);
const markdownHandler = new MarkdownHandler(paragraphContainer);
const connectionManager = new ConnectionManager();

// 将管理器暴露到全局，供其他模块使用
window.cardManager = cardManager;
window.markdownHandler = markdownHandler;
window.connectionManager = connectionManager;

// 添加测试函数到全局作用域
window.testContainerUpdate = (cardId) => {
    if (window.connectionManager) {
        window.connectionManager.testContainerUpdate(cardId);
    } else {
        console.log('ConnectionManager not available');
    }
};

// 监听窗口大小变化和滚动，更新连接线
window.addEventListener('resize', () => connectionManager.updateConnections());
window.addEventListener('scroll', () => connectionManager.updateConnections());

// 设置拖拽功能
// 拖拽开始时记录内容
promptOutput.addEventListener('dragstart', (e) => {
    const content = promptOutput.textContent.trim();
    if (content && content !== '等待第一次提交...' && content !== 'AI思考中...') {
        e.dataTransfer.setData('text/plain', content);
        // 添加拖拽效果
        promptOutput.style.opacity = '0.5';
    } else {
        e.preventDefault();
    }
});

// 拖拽结束时恢复样式
promptOutput.addEventListener('dragend', () => {
    promptOutput.style.opacity = '1';
});

// 允许放置
paragraphContainer.addEventListener('dragover', (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
});

// 处理放置事件
paragraphContainer.addEventListener('drop', (e) => {
    e.preventDefault();
    const content = e.dataTransfer.getData('text/plain');
    if (content) {
        // 计算放置位置，考虑滚动偏移
        const rect = paragraphContainer.getBoundingClientRect();
        const scrollTop = paragraphContainer.scrollTop; // 获取容器的垂直滚动位置
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top + scrollTop; // 加上滚动偏移
        
        // 创建新卡片
        const card = markdownHandler.createCard(content);
        card.style.left = `${x - 150}px`; // 卡片宽度的一半
        card.style.top = `${y - 75}px`;  // 卡片高度的一半
    }
});

// 添加默认卡片
async function addDefaultCards() {
    // 添加第一个卡片
    const card1 = cardManager.addCard(
        '标题',
        '请以简洁、清晰的语言描述你希望实现的功能。'
    );
    // console.log('Added card 1:', card1.id);

    // 等待一毫秒以确保时间戳不同
    await new Promise(resolve => setTimeout(resolve, 1));

}

// 添加默认文本卡片
function addDefaultTextCard() {
    const defaultText = `欢迎使用AI助手！这是一个示例卡片，想要流畅地使用，你只需要记住一个规则——插头插在插座上：左边的插头插在右边的插座上，以及上面的插头插在下面的插座上。`;

    const card = markdownHandler.createCard(defaultText);
    card.style.left = '10px';
    card.style.top = '10px';

    // 添加第二个示例卡片
    const anotherCardText = `这是另一个示例卡片，你可以拖动、缩放、连接、删除它们。你也可以点击右下角的 “+”号添加新卡片。`;
    const anotherCard = markdownHandler.createCard(anotherCardText);
    anotherCard.style.left = '10px';
    anotherCard.style.top = '170px'; // 在第一个卡片下方
}

// 在页面加载完成后添加默认卡片
document.addEventListener('DOMContentLoaded', () => {
    addDefaultCards();  // 添加默认提示词卡片
    addDefaultTextCard();  // 添加默认文本卡片
    
    // 初始化最大ID值
    initializeMaxCardIds();
});

// 初始化最大卡片ID值
function initializeMaxCardIds() {
    // 初始化文本卡片最大ID
    const textCards = document.querySelectorAll('.paragraph-card');
    if (textCards.length > 0) {
        // 使用层次化ID管理器初始化
        hierarchicalIdManager.initializeFromExistingCards(Array.from(textCards));
        markdownHandler.maxTextCardId = hierarchicalIdManager.baseCounter;

        console.log('[Script] Initialized with hierarchical ID manager, base counter:', hierarchicalIdManager.baseCounter);
    } else {
        // 如果没有现有卡片，使用传统方法
        let maxId = 0;
        textCards.forEach(card => {
            const cardId = card.dataset.cardId;
            if (cardId && cardId.startsWith('text_card_')) {
                const idNum = parseInt(cardId.replace('text_card_', ''));
                if (!isNaN(idNum) && idNum > maxId) {
                    maxId = idNum;
                }
            }
        });
        markdownHandler.maxTextCardId = maxId;
        hierarchicalIdManager.updateBaseCounter(maxId);
    }

    // 初始化提示词卡片最大ID（如果需要）
    if (window.cardManager) {
        window.cardManager.initializeMaxPromptCardId();
    }
}

// 修改卡片选择回调
cardManager.onCardSelected = (hasSelection) => {
    submitButton.disabled = !hasSelection;
    // 当存在选择时，更新提交按钮文本以反映多选状态
    if (hasSelection) {
        const count = cardManager.getSelectedCount();
        if (count > 1) {
            submitButton.textContent = `提交(已选择${count}个提示词)`;
        } else {
            submitButton.textContent = '提交';
        }
    } else {
        submitButton.textContent = '提交';
    }
};

// 添加新卡片按钮
document.getElementById('add-card').addEventListener('click', () => {
    cardManager.showEditDialog(null);
});

// 在初始化实验日志和连接日志存储后添加
window.experimentLogs = [];
window.connectionLogs = [];
window.editLogs = []; // 新增：编辑记录存储

// 修改工具函数，使其生成正确的北京时间字符串（带有+08:00时区标识）
function getBeijingTimeISOString() {
    const now = new Date();
    // 创建一个表示当前时间的日期对象
    const year = now.getUTCFullYear();
    const month = String(now.getUTCMonth() + 1).padStart(2, '0');
    const day = String(now.getUTCDate()).padStart(2, '0');
    
    // 获取UTC时间
    const hours = String(now.getUTCHours()).padStart(2, '0');
    const minutes = String(now.getUTCMinutes()).padStart(2, '0');
    const seconds = String(now.getUTCSeconds()).padStart(2, '0');
    const milliseconds = String(now.getUTCMilliseconds()).padStart(3, '0');
    
    // 计算北京时间（UTC+8）
    const beijingHours = (parseInt(hours) + 8) % 24;
    const beijingHoursStr = String(beijingHours).padStart(2, '0');
    
    // 日期可能需要加1（如果UTC时间是16:00以后）
    let beijingDay = day;
    let beijingMonth = month;
    let beijingYear = year;
    
    if (parseInt(hours) >= 16) { // 16:00 UTC = 00:00 北京时间（第二天）
        const tomorrow = new Date(Date.UTC(year, parseInt(month) - 1, parseInt(day) + 1));
        beijingYear = tomorrow.getUTCFullYear();
        beijingMonth = String(tomorrow.getUTCMonth() + 1).padStart(2, '0');
        beijingDay = String(tomorrow.getUTCDate()).padStart(2, '0');
    }
    
    // 返回格式化的北京时间字符串，带有+08:00时区标识
    return `${beijingYear}-${beijingMonth}-${beijingDay}T${beijingHoursStr}:${minutes}:${seconds}.${milliseconds}+08:00`;
}

// 修改提交按钮的处理逻辑，以记录实验数据
submitButton.addEventListener('click', async () => {
    const selectedCards = cardManager.getSelectedCards();
    if (selectedCards.length === 0) return;

    // Helper to find the head of a text card chain by traversing backwards
    const findChainHead = (startCard) => {
        if (!startCard || !startCard.dataset.cardId) return startCard;

        let headId = startCard.dataset.cardId;
        const visited = new Set([headId]);
        const maxIter = 100; // Safety break for potential loops
        let iterations = 0;

        while (iterations++ < maxIter) {
            let foundParent = false;
            if (window.connectionManager && window.connectionManager.chainConnections) {
                // Find a card that has the current 'headId' as its 'next' connection
                for (const [prevId, nextId] of window.connectionManager.chainConnections.entries()) {
                    if (nextId === headId && !visited.has(prevId)) {
                        headId = prevId;
                        visited.add(headId);
                        foundParent = true;
                        break;
                    }
                }
            }
            if (!foundParent) break; // No more parents found, we are at the head
        }
        return document.querySelector(`.paragraph-card[data-card-id="${headId}"]`);
    };

    try {
        const modelInfo = window.getCurrentModel();
        let actualModel = '';
        if (modelInfo.model === 'tongyi') {
            actualModel = 'qwen-turbo';
        } else if (modelInfo.model === 'deepseek-v3') {
            actualModel = MODEL_CONFIG.DEEPSEEK.MODELS.V3;
        } else if (modelInfo.model === 'deepseek-r1') {
            actualModel = MODEL_CONFIG.DEEPSEEK.MODELS.R1;
        } else if (modelInfo.model === 'custom' && API_CONFIG.CUSTOM_MODEL) {
            actualModel = API_CONFIG.CUSTOM_MODEL.MODEL;
        }

        console.log('使用模型:', actualModel);
        submitButton.disabled = true;
        
        const processQueue = [];
        for (const promptCard of selectedCards) {
            const promptPort = promptCard.element.querySelector('.connection-port');
            if (!promptPort) continue;
            const textCards = promptCard.getAllConnectedTextCards(0);
            if (textCards.length === 0) continue;
            textCards.forEach(textCard => {
                processQueue.push({ promptCard, textCard });
            });
        }
        
        const totalTasks = processQueue.length;
        if (totalTasks === 0) {
            showAlert('所选Prompt卡片未连接任何文本卡片');
            submitButton.disabled = false; // Re-enable button if no tasks
            return;
        }
        
        let completedTasks = 0;
        const progressElement = document.createElement('div');
        progressElement.className = 'processing-progress';
        progressElement.innerHTML = `<span>正在处理: 0/${totalTasks}</span>`;
        document.body.appendChild(progressElement);
        
        for (const task of processQueue) {
            const { promptCard, textCard } = task;
            // 获取原始的、未替换占位符的提示词模板
            const originalPromptTemplate = promptCard.prompt; 
            // 获取替换了占位符后，实际发送给AI的提示词
            const finalPromptSentToAI = promptCard.getPromptWithConnections(textCard);
            
            // 修正：获取完整的链式卡片内容
            const headOfChain = findChainHead(textCard);
            let inputText = '';
            if (window.connectionManager && typeof window.connectionManager.getFullChainFrom === 'function') {
                const chainCards = window.connectionManager.getFullChainFrom(headOfChain || textCard);
                if (chainCards && chainCards.length > 0) {
                    inputText = chainCards.map(c => c.querySelector('.card-content').textContent.trim()).join('\n\n');
                } else {
                    inputText = textCard.querySelector('.card-content').textContent; // Fallback
                }
            } else {
                inputText = textCard.querySelector('.card-content').textContent; // Fallback
            }

            completedTasks++;
            progressElement.innerHTML = `<span>正在处理: ${completedTasks}/${totalTasks}</span>`;
            
            try {
                const response = await callAIAPI(finalPromptSentToAI, modelInfo.model);
                
                // 创建日志条目
                // 获取文本卡片ID（检查是否为链式卡片）
                let textCardId = textCard.dataset.cardId || textCard.id;
                const chainId = getChainIdForCard(textCard);
                if (chainId) {
                    textCardId = chainId;
                    console.log('[ExperimentLog] Using chain ID for text card:', textCardId);
                } else {
                    console.log('[ExperimentLog] Using individual card ID:', textCardId);
                }

                const logEntry = {
                    timestamp: getBeijingTimeISOString(),
                    promptCardId: promptCard.id,
                    promptCardTitle: promptCard.title,
                    originalPromptTemplate: originalPromptTemplate,
                    textCardId: textCardId,
                    inputText: inputText, // 使用修正后的完整文本
                    finalPromptSentToAI: finalPromptSentToAI,
                    outputTextAI: response,
                    modelUsed: actualModel
                };
                window.experimentLogs.push(logEntry); // 存储日志

                // 获取源卡片信息
                const textCardRect = textCard.getBoundingClientRect();
                const sourceColor = window.getComputedStyle(textCard).backgroundColor;
                const containerRect = paragraphContainer.getBoundingClientRect();
                const connectedPrompts = window.connectionManager.getConnectedPromptCards(textCard);
                const promptIndex = connectedPrompts.findIndex(card => card.id === promptCard.id);

                // 创建子卡片，使用层次化ID
                const parentCardId = textCardId; // 使用之前确定的textCardId（可能是组合ID）
                const newCard = markdownHandler.createCard(response, 0, null, parentCardId);
                newCard.style.backgroundColor = sourceColor;
                newCard.dataset.cardColor = sourceColor;

                console.log('[ExperimentSubmit] Created child card:', newCard.dataset.cardId, 'for parent:', parentCardId);
                let baseOffsetX = parseInt(textCard.style.left) + textCardRect.width + 20;
                const cardWidth = 300;
                const cardSpacing = 10;
                const extraOffsetX = promptIndex * (cardWidth + cardSpacing);
                const offsetX = baseOffsetX + extraOffsetX;
                const offsetY = parseInt(textCard.style.top);
                const maxX = containerRect.width - cardWidth;
                newCard.style.left = `${Math.min(offsetX, maxX)}px`;
                newCard.style.top = `${offsetY}px`;

            } catch (error) {
                console.error(`处理失败 (${promptCard.title} -> ${textCard.id || textCard.dataset.cardId}):`, error);
                // 记录失败的尝试（可选）
                const errorLogEntry = {
                    timestamp: getBeijingTimeISOString(),
                    promptCardId: promptCard.id,
                    promptCardTitle: promptCard.title,
                    originalPromptTemplate: originalPromptTemplate,
                    textCardId: textCard.dataset.cardId || textCard.id,
                    inputText: inputText,
                    finalPromptSentToAI: finalPromptSentToAI,
                    error: error.message,
                    modelUsed: actualModel
                };
                window.experimentLogs.push(errorLogEntry);
                showAlert(`处理失败: ${error.message}`);
            }
        }
        
        progressElement.remove();

    } catch (error) {
        console.error('Error:', error.message);
        showAlert('错误: ' + error.message);
    } finally {
        submitButton.disabled = false;
        const count = cardManager.getSelectedCount();
        if (count > 1) {
            submitButton.textContent = `提交(${count})`;
        } else {
            submitButton.textContent = '提交';
        }
    }
});

// 辅助函数：获取卡片所属的链式卡片组合ID
function getChainIdForCard(card) {
    if (!card || !card.dataset || !card.dataset.cardId) {
        return null;
    }

    const cardId = card.dataset.cardId;
    console.log('[ChainLookup] Looking for chain ID for card:', cardId);

    // 检查connectionManager是否存在
    if (!window.connectionManager || !window.connectionManager.groupContainers) {
        console.log('[ChainLookup] ConnectionManager or groupContainers not available');
        return null;
    }

    // 遍历所有的组容器，查找包含此卡片的容器
    for (const [headCardId, containerData] of window.connectionManager.groupContainers.entries()) {
        if (containerData && containerData.childCardIds && containerData.childCardIds.has(cardId)) {
            const chainId = containerData.containerElement?.dataset?.chainId;
            console.log('[ChainLookup] Found card in chain container, chain ID:', chainId);
            return chainId;
        }
    }

    console.log('[ChainLookup] Card not found in any chain container');
    return null;
}

// 修改记录连接操作的全局函数
window.logConnectionOperation = function(operationType, startCard, endCard, connectionId = null) {
    if (!window.connectionLogs) window.connectionLogs = [];

    // 获取起始卡片ID（检查是否为链式卡片）
    let startCardId = startCard?.dataset?.cardId || startCard?.id || 'unknown';
    let startCardType = startCard?.classList?.contains('prompt-card') ? 'prompt' : 'text';

    // 如果起始卡片是链式卡片的一部分，使用链式卡片的组合ID
    const startCardChainId = getChainIdForCard(startCard);
    if (startCardChainId) {
        startCardId = startCardChainId;
        startCardType = 'chain'; // 新增类型：链式卡片
        console.log('[ConnectionLog] Using start card chain ID:', startCardId);
    } else {
        console.log('[ConnectionLog] Start card not in chain:', startCard);
    }

    // 获取目标卡片ID（检查是否为链式卡片）
    let endCardId = endCard?.dataset?.cardId || endCard?.id || 'unknown';
    let endCardType = endCard?.classList?.contains('prompt-card') ? 'prompt' : 'text';

    // 如果目标卡片是链式卡片的一部分，使用链式卡片的组合ID
    const endCardChainId = getChainIdForCard(endCard);
    if (endCardChainId) {
        endCardId = endCardChainId;
        endCardType = 'chain'; // 新增类型：链式卡片
        console.log('[ConnectionLog] Using end card chain ID:', endCardId);
    } else {
        console.log('[ConnectionLog] End card not in chain:', endCard);
    }

    const logEntry = {
        timestamp: getBeijingTimeISOString(), // 使用北京时间
        operationType: operationType, // 'connect' 或 'disconnect'
        startCardId: startCardId,
        startCardType: startCardType,
        endCardId: endCardId,
        endCardType: endCardType,
        connectionId: connectionId
    };

    window.connectionLogs.push(logEntry);
    console.log(`[ConnectionLog] 记录${operationType}操作: ${startCardId} -> ${endCardId}`);
}

// 修改记录编辑操作的全局函数
window.logEditOperation = function(cardId, cardType, operationType, oldContent, newContent) {
    if (!window.editLogs) window.editLogs = [];
    
    const logEntry = {
        timestamp: getBeijingTimeISOString(), // 使用北京时间
        cardId: cardId,
        cardType: cardType, // 'prompt' 或 'text'
        operationType: operationType, // 'create', 'edit', 'delete', 'restore'
        oldContent: oldContent,
        newContent: newContent
    };
    
    window.editLogs.push(logEntry);
    console.log(`[EditLog] 记录${operationType}操作: ${cardId} (${cardType})`);
}

// 修改导出提交记录按钮的事件处理，移除二次转换
document.addEventListener('DOMContentLoaded', () => {
    const exportButton = document.getElementById('export-logs-button');
    if (exportButton) {
        exportButton.addEventListener('click', () => {
            if (window.experimentLogs.length === 0) {
                showAlert('没有实验数据可导出。');
                return;
            }

            // 直接使用原始日志数据，不进行任何ID映射
            const dataToExport = {
                totalSubmissions: window.experimentLogs.length,
                logEntries: window.experimentLogs
                // 完全移除idMappings字段
            };

            const jsonData = JSON.stringify(dataToExport, null, 2);
            const blob = new Blob([jsonData], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = 'experiment_data.json';
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
        });
    }

    // 修改导出连接记录按钮的事件处理
    const exportConnectionsButton = document.getElementById('export-connections-button');
    if (exportConnectionsButton) {
        exportConnectionsButton.addEventListener('click', exportConnectionsHandler);
    }

    // 修改导出编辑记录按钮的事件处理
    const exportEditsButton = document.getElementById('export-edits-button');
    if (exportEditsButton) {
        exportEditsButton.addEventListener('click', exportEditsHandler);
    }
});

// 定义导出连接记录的处理函数（包含连接操作和卡片操作）
function exportConnectionsHandler() {
    const hasConnectionLogs = window.connectionLogs && window.connectionLogs.length > 0;
    const hasEditLogs = window.editLogs && window.editLogs.length > 0;

    if (!hasConnectionLogs && !hasEditLogs) {
        showAlert('没有连接操作记录和卡片操作记录可导出。');
        return;
    }

    // 处理连接记录
    const connectionLogs = hasConnectionLogs ? window.connectionLogs.map(log => {
        return {
            timestamp: log.timestamp,
            category: 'connection',
            operationType: log.operationType,
            connectionId: log.connectionId,
            startCardId: log.startCardId,
            startCardType: log.startCardType,
            endCardId: log.endCardId,
            endCardType: log.endCardType
        };
    }) : [];

    // 处理编辑记录（包括删除和恢复）
    const editLogs = hasEditLogs ? window.editLogs.map(log => {
        return {
            timestamp: log.timestamp,
            category: 'card_operation',
            operationType: log.operationType,
            cardId: log.cardId,
            cardType: log.cardType,
            oldContent: log.oldContent,
            newContent: log.newContent
        };
    }) : [];

    // 合并所有记录并按时间排序
    const allLogs = [...connectionLogs, ...editLogs].sort((a, b) =>
        new Date(a.timestamp) - new Date(b.timestamp)
    );

    // 创建并下载JSON文件
    const dataStr = JSON.stringify({
        totalRecords: allLogs.length,
        connectionRecords: connectionLogs.length,
        cardOperationRecords: editLogs.length,
        logs: allLogs
    }, null, 2);
    const dataUri = 'data:application/json;charset=utf-8,'+ encodeURIComponent(dataStr);
    const exportFileDefaultName = `operation_logs_${new Date().toISOString().slice(0,19).replace(/:/g,'-')}.json`;

    const linkElement = document.createElement('a');
    linkElement.setAttribute('href', dataUri);
    linkElement.setAttribute('download', exportFileDefaultName);
    linkElement.click();
}

// 定义导出编辑记录的处理函数
function exportEditsHandler() {
    if (window.editLogs.length === 0) {
        showAlert('没有编辑操作记录可导出。');
        return;
    }

    // 直接使用原始ID，不再重新映射
    const simplifiedLogs = window.editLogs.map(log => {
        return {
            timestamp: log.timestamp,
            cardId: log.cardId,
            cardType: log.cardType,
            operationType: log.operationType, // 添加操作类型
            oldContent: log.oldContent,      // 添加旧内容
            newContent: log.newContent       // 添加新内容
        };
    });

    // 创建并下载JSON文件
    const dataStr = JSON.stringify({
        totalEdits: simplifiedLogs.length,
        editLogs: simplifiedLogs
    }, null, 2);
    const dataUri = 'data:application/json;charset=utf-8,'+ encodeURIComponent(dataStr);
    const exportFileDefaultName = `edit_logs_${new Date().toISOString().slice(0,19).replace(/:/g,'-')}.json`;
    
    const linkElement = document.createElement('a');
    linkElement.setAttribute('href', dataUri);
    linkElement.setAttribute('download', exportFileDefaultName);
    linkElement.click();
}

// 定义导出实验记录的处理函数
function exportExperimentsHandler() {
    if (window.experimentLogs.length === 0) {
        showAlert('没有实验记录可导出。');
        return;
    }

    // 直接使用原始ID，不再重新映射
    const simplifiedLogs = window.experimentLogs.map(log => {
        return {
            timestamp: log.timestamp,
            promptCardId: log.promptCardId,
            promptCardTitle: log.promptCardTitle,
            originalPromptTemplate: log.originalPromptTemplate,
            textCardId: log.textCardId,
            inputText: log.inputText,
            finalPromptSentToAI: log.finalPromptSentToAI,
            outputTextAI: log.outputTextAI,
            modelUsed: log.modelUsed
        };
    });

    const dataToExport = {
        totalSubmissions: simplifiedLogs.length,
        logEntries: simplifiedLogs
        // 移除了idMappings字段，因为我们不再进行ID映射
    };

    const jsonData = JSON.stringify(dataToExport, null, 2);
    const blob = new Blob([jsonData], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'experiment_data.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

// 初始化 Markdown 处理器
markdownHandler.init();

// 创建隐藏的文件输入框
const fileInput = document.createElement('input');
fileInput.type = 'file';
fileInput.accept = '.md';
fileInput.style.display = 'none';
document.body.appendChild(fileInput);

// 处理文件导入
fileInput.addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (file) {
        await markdownHandler.handleFileImport(file);
        // 重置文件输入框的值，这样可以重复导入相同的文件
        fileInput.value = '';
    }
});

// 触发文件选择
document.getElementById('import-button').addEventListener('click', () => {
    fileInput.click();
});

// 导出Markdown文件
document.getElementById('export-button').addEventListener('click', () => {
    const cards = Array.from(document.querySelectorAll('.paragraph-card'));
    
    // 按y坐标排序，y相同时按x坐标排序
    cards.sort((a, b) => {
        const aY = parseInt(a.style.top);
        const bY = parseInt(b.style.top);
        if (aY === bY) {
            const aX = parseInt(a.style.left);
            const bX = parseInt(b.style.left);
            return aX - bX;
        }
        return aY - bY;
    });

    // 提取文本内容并用双换行符连接
    const content = cards
        .map(card => card.querySelector('.card-content').textContent.trim())
        .filter(text => text) // 过滤掉空文本
        .join('\n\n');

    // 创建Blob对象
    const blob = new Blob([content], { type: 'text/markdown' });
    
    // 创建下载链接
    const downloadLink = document.createElement('a');
    downloadLink.href = URL.createObjectURL(blob);
    downloadLink.download = 'exported_document.md';
    
    // 触发下载
    document.body.appendChild(downloadLink);
    downloadLink.click();
    document.body.removeChild(downloadLink);
    
    // 清理URL对象
    URL.revokeObjectURL(downloadLink.href);
});

// 添加删除所有段落的功能
document.getElementById('clear-paragraphs').addEventListener('click', () => {
    showConfirm('确定要删除所有段落卡片吗？此操作不可撤销。').then((confirmed) => {
        if (confirmed) {
            // 清空所有段落卡片
            paragraphContainer.innerHTML = '';
            
            // 清除所有连接
            if (window.connectionManager) {
                window.connectionManager.clearAllConnections();
            }

            // 重置导入计数器
            markdownHandler.importCount = 0;
        }
    });
});

// 模拟API调用
async function mockApiCall(message, model) {
    // 模拟网络延迟
    await new Promise(resolve => setTimeout(resolve, 500));
    return `[本地模式] 当前使用的是模拟数据。如需调用在线API，请切换到在线API模式，或使用本地的 Ollama 模型。`;
}

// 显示自定义模型配置对话框
function showCustomModelDialog() {
    const dialog = document.createElement('div');
    dialog.className = 'custom-model-dialog';
    dialog.innerHTML = `
        <div class="custom-model-content">
            <h3>配置自定义模型</h3>
            <div class="form-group">
                <label for="base-url">Base URL</label>
                <input type="text" id="base-url" placeholder="例如：https://api.openai.com/v1" value="${API_CONFIG.CUSTOM_MODEL?.BASE_URL || ''}">
                <div class="hint">API 服务器的基础 URL</div>
            </div>
            <div class="form-group">
                <label for="api-key">API Key</label>
                <input type="password" id="api-key" placeholder="输入你的 API Key" value="${API_CONFIG.CUSTOM_MODEL?.API_KEY || ''}">
                <div class="hint">用于认证的 API 密钥</div>
            </div>
            <div class="form-group">
                <label for="model-name">模型名称</label>
                <input type="text" id="model-name" placeholder="例如：gpt-3.5-turbo" value="${API_CONFIG.CUSTOM_MODEL?.MODEL || ''}">
                <div class="hint">要使用的模型标识符</div>
            </div>
            <div class="custom-model-buttons">
                <button class="cancel-btn">取消</button>
                <button class="save-btn">保存</button>
            </div>
        </div>
    `;

    // 保存按钮事件
    dialog.querySelector('.save-btn').addEventListener('click', () => {
        const baseUrl = dialog.querySelector('#base-url').value.trim().replace(/\/+$/, '');
        const apiKey = dialog.querySelector('#api-key').value.trim();
        const model = dialog.querySelector('#model-name').value.trim();

        if (!baseUrl || !apiKey || !model) return showAlert('请填写所有必要信息');

        // 更新配置并保存到浏览器本地存储
        API_CONFIG.CUSTOM_MODEL = {
            BASE_URL: baseUrl,
            API_KEY: apiKey,
            MODEL: model
        };

        try {
            localStorage.setItem(CUSTOM_MODEL_STORAGE_KEY, JSON.stringify(API_CONFIG.CUSTOM_MODEL));
        } catch (error) {
            console.warn('保存自定义模型配置到本地存储失败:', error);
        }

        showAlert('配置已保存到当前浏览器，刷新页面后仍会保留！').then(() => {
            dialog.remove();
        });
    });

    // 取消按钮事件
    dialog.querySelector('.cancel-btn').addEventListener('click', () => {
        dialog.remove();
        if (!API_CONFIG.CUSTOM_MODEL?.BASE_URL) {
            // 如果没有配置，回到默认模型
            const defaultOption = document.querySelector('.model-option[data-model="tongyi"]');
            defaultOption.click();
        }
    });

    document.body.appendChild(dialog);
}

// 显示 Ollama 配置对话框
async function showOllamaDialog() {
    const dialog = document.createElement('div');
    dialog.className = 'ollama-dialog';
    dialog.innerHTML = `
        <div class="ollama-content">
            <h3>配置本地模型</h3>
            <div class="description">
                请确保：<br>
                1. 已经安装 Ollama；<br>
                2. 已经安装本地模型；<br>
                3. Ollama 处于启动服务状态。
            </div>
            <div class="form-group">
                <label>选择模型</label>
                <div class="model-list">
                    <div class="loading">正在获取可用模型列表...</div>
                </div>
            </div>
            <div class="ollama-buttons">
                <button class="cancel-btn">取消</button>
                <button class="confirm-btn" disabled>确定</button>
            </div>
        </div>
    `;

    document.body.appendChild(dialog);

    // 获取可用模型列表
    try {
        // 首先检查 Ollama 服务是否在运行
        const healthCheck = await fetch(OLLAMA_BASE_URL);
        if (!healthCheck.ok) {
            throw new Error('无法连接到 Ollama 服务');
        }
        
        // 获取已安装的模型列表
        const response = await fetch(`${OLLAMA_BASE_URL}/api/tags`);
        if (!response.ok) {
            throw new Error('无法获取模型列表');
        }
        
        const data = await response.json();
        const modelList = dialog.querySelector('.model-list');
        const confirmBtn = dialog.querySelector('.confirm-btn');
        
        // 检查是否有模型
        if (data.models && data.models.length > 0) {
            modelList.innerHTML = data.models.map(model => {
                // 获取模型大小（转换为GB）
                const sizeInGB = (model.size / 1024 / 1024 / 1024).toFixed(2);
                // 获取参数大小
                const paramSize = model.details?.parameter_size || '未知';
                // 获取量化级别
                const quantLevel = model.details?.quantization_level || '未知';
                
                return `
                    <div class="model-option" data-name="${model.name}">
                        <input type="radio" name="ollama-model" id="model-${model.name}" value="${model.name}">
                        <label for="model-${model.name}">
                            <div class="model-name">${model.name}</div>
                            <div class="model-info">
                                参数量: ${paramSize} | 
                                量化: ${quantLevel} | 
                                大小: ${sizeInGB}GB
                            </div>
                        </label>
                    </div>
                `;
            }).join('');

            // 启用确定按钮
            confirmBtn.disabled = false;

            // 添加选择事件
            modelList.addEventListener('change', (e) => {
                if (e.target.type === 'radio') {
                    window.ollamaModel = e.target.value;
                }
            });
        } else {
            modelList.innerHTML = `
                <div class="error">未安装任何模型</div>`;
        }
    } catch (error) {
        dialog.querySelector('.model-list').innerHTML = `
            <div class="error">未连接到 Ollama</div>
        `;
    }

    // 取消按钮事件
    dialog.querySelector('.cancel-btn').addEventListener('click', () => {
        dialog.remove();
        // 如果没有配置，回到默认模型
        const defaultOption = document.querySelector('.model-option[data-model="tongyi"]');
        defaultOption.click();
    });

    // 确定按钮事件
    dialog.querySelector('.confirm-btn').addEventListener('click', () => {
        if (!window.ollamaModel) return showAlert('请选择一个模型');
        dialog.remove();
    });
}

// 修改 initializeModelSelector 函数
function initializeModelSelector() {
    const modelSelector = document.getElementById('model-selector');
    const modelDropdown = document.querySelector('.model-dropdown');
    const modelOptions = document.querySelectorAll('.model-option');
    
    // 如果浏览器已保存自定义模型配置，默认选中自定义模型；否则默认通义千问
    const hasSavedCustomModel = Boolean(
        API_CONFIG.CUSTOM_MODEL?.BASE_URL &&
        API_CONFIG.CUSTOM_MODEL?.API_KEY &&
        API_CONFIG.CUSTOM_MODEL?.MODEL
    );
    let currentModel = hasSavedCustomModel ? 'custom' : 'tongyi';
    
    // 设置初始选中状态
    modelOptions.forEach(opt => {
        if (opt.dataset.model === currentModel) {
            opt.classList.add('selected');
        } else {
            opt.classList.remove('selected');
        }
    });

    // 切换下拉菜单
    modelSelector.addEventListener('click', (e) => {
        e.stopPropagation();
        modelSelector.classList.toggle('active');
        modelDropdown.classList.toggle('show');
    });

    // 选择模型
    modelOptions.forEach(option => {
        option.addEventListener('click', (e) => {
            e.stopPropagation();
            const model = option.dataset.model;
            
            if (model === 'custom') {
                showCustomModelDialog();
            } else if (model === 'ollama') {
                showOllamaDialog();
            }
            
            // 更新选中状态
            modelOptions.forEach(opt => opt.classList.remove('selected'));
            option.classList.add('selected');
            
            currentModel = model;
            modelDropdown.classList.remove('show');
            modelSelector.classList.remove('active');
        });
    });

    // 点击其他地方关闭下拉菜单
    document.addEventListener('click', () => {
        modelDropdown.classList.remove('show');
        modelSelector.classList.remove('active');
    });

    // 获取当前选中的模型和配置
    window.getCurrentModel = () => ({
        model: currentModel,
        config: currentModel === 'custom' ? API_CONFIG.CUSTOM_MODEL : null,
        ollamaModel: currentModel === 'ollama' ? window.ollamaModel : null
    });
}

// 修改 callAIAPI 函数
async function callAIAPI(message, model) {
    const modelInfo = window.getCurrentModel();
    
    // Ollama 模式，不受开发模式影响
    if (modelInfo.model === 'ollama') {
        if (!window.ollamaModel) {
            throw new Error('未选择 Ollama 模型');
        }

        try {
            const response = await fetch(`${OLLAMA_BASE_URL}/api/generate`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    model: window.ollamaModel,
                    prompt: message,
                    system: API_CONFIG.SYSTEM_MESSAGE.content,
                    stream: true, // 启用流式传输
                })
            });

            if (!response.ok) {
                const errorData = await response.json();
                console.error('Ollama API 错误:', errorData);
                throw new Error(`Ollama API调用失败: ${errorData.error || '未知错误'}`);
            }

            // 处理流式响应
            const reader = response.body.getReader();
            const decoder = new TextDecoder('utf-8');
            let result = '';
            promptOutput.textContent = '';
            const processStream = async () => {
                while (true) {
                    const { done, value } = await reader.read();
                    if (done) break;
                    try{
                        const chunk = JSON.parse(decoder.decode(value, { stream: true }));
                        if(chunk.response) {
                            result += chunk.response;
                            promptOutput.textContent += chunk.response;
                            promptOutput.scrollTop = promptOutput.scrollHeight;
                        }
                    } catch { }
                }
                return result;
            };
            return processStream();
        } catch (error) {
            if (error.message.includes('Failed to fetch')) {
                throw new Error('无法连接到 Ollama 服务。请确保：\n1. Ollama 已安装\n2. 已运行 `ollama serve`\n3. 选择的模型已经下载并运行');
            }
            throw error;
        }
    }
    
    // 在本地模式下，除了 Ollama 外的其他模型都使用模拟数据
    if (isDevelopment) {
        console.log('本地模式');
        return `[本地模式] 当前仅支持本地的 Ollama 模型。如需调用在线API，请切换到在线API模式，即访问 http://localhost:3000 而不是 http://127.0.0.1:3000`;
    }

    // 其他模型的处理逻辑保持不变
    if (modelInfo.model === 'custom') {
        if (!API_CONFIG.CUSTOM_MODEL?.BASE_URL || !API_CONFIG.CUSTOM_MODEL?.API_KEY || !API_CONFIG.CUSTOM_MODEL?.MODEL) {
            throw new Error('自定义模型未配置完整，请点击提交按钮右侧下拉菜单选择「自定义」填写 Base URL、API Key 和模型名称');
        }

        const customBaseUrl = API_CONFIG.CUSTOM_MODEL.BASE_URL.replace(/\/+$/, '');

        try {
            const response = await fetch(`${customBaseUrl}/chat/completions`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${API_CONFIG.CUSTOM_MODEL.API_KEY}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    model: API_CONFIG.CUSTOM_MODEL.MODEL,
                    messages: [
                        API_CONFIG.SYSTEM_MESSAGE,
                        {
                            role: 'user',
                            content: message
                        }
                    ],
                    stream: true,
                })
            });

            if (!response.ok) {
                const errorData = await response.json();
                console.error('自定义模型 API 错误:', errorData);
                throw new Error(`API调用失败: ${errorData.error?.message || '未知错误'}`);
            }

            // 处理流式响应
            const reader = response.body.getReader();
            const decoder = new TextDecoder('utf-8');
            let result = '';
            promptOutput.textContent = '';
            const processStream = async () => {
                while (true) {
                    const { done, value } = await reader.read();
                    if (done) break;
                    try {
                        const chunk = decoder.decode(value, { stream: true });
                        const lines = chunk.split('\n').filter(line => line.trim() !== '');
                        for (const line of lines) {
                            if (line.startsWith("data: ")) {
                                const data = line.slice(6).trim();
                                if (data === "[DONE]") return result;
                                try {
                                    const parsedData = JSON.parse(data);
                                    const content = parsedData.choices[0]?.delta?.content || '';
                                    result += content;
                                    promptOutput.textContent += content;
                                    promptOutput.scrollTop = promptOutput.scrollHeight;
                                } catch { }
                            }
                        }
                    } catch { }
                }
            };
            return processStream();
        } catch (error) {
            throw error;
        }
    } else if (modelInfo.model === 'tongyi') {
        if (!isConfiguredKey(API_CONFIG.TONGYI_API_KEY, 'your-tongyi-api-key-here')) {
            throw new Error('未配置通义千问 API Key，请点击提交按钮右侧下拉菜单选择「自定义」配置你的 API Key');
        }
        try {
            const response = await fetch("https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions", {
                method: 'POST',
                headers: {
                    'Authorization': API_CONFIG.TONGYI_API_KEY,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    model: 'qwen-plus',
                    messages: [
                        API_CONFIG.SYSTEM_MESSAGE,
                        {
                            role: 'user',
                            content: message
                        }
                    ],
                    stream: true,
                    stream_options:{
                        include_usage: true
                    }
                })
            });

            if (!response.ok) {
                const errorData = await response.json();
                console.error('通义千问 API 错误:', errorData);
                throw new Error(`API调用失败: ${errorData.message || '未知错误'}`);
            }

            // 处理流式响应
            const reader = response.body.getReader();
            const decoder = new TextDecoder('utf-8');
            let result = '';
            promptOutput.textContent = '';
            const processStream = async () => {
                while (true) {
                    const { done, value } = await reader.read();
                    if (done) break;
                    try {
                        const chunk = decoder.decode(value, { stream: true });
                        const lines = chunk.split('\n').filter(line => line.trim() !== '');
                        for (const line of lines) {
                            if (line.startsWith("data: ")) {
                                const data = line.slice(6).trim();
                                if (data === "[DONE]") return result;
                                try {
                                    const parsedData = JSON.parse(data);
                                    const content = parsedData.choices?.[0]?.delta?.content || '';
                                    result += content;
                                    promptOutput.textContent += content;
                                    promptOutput.scrollTop = promptOutput.scrollHeight;
                                } catch { }
                            }
                        }
                    } catch { }
                }
            };
            return processStream();
        } catch (error) {
            throw error;
        }
    } else if (modelInfo.model === 'deepseek-v3' || modelInfo.model === 'deepseek-r1') {
        if (!isConfiguredKey(API_CONFIG.DEEPSEEK_API_KEY, 'your-deepseek-api-key-here')) {
            throw new Error('未配置 DeepSeek API Key，请点击提交按钮右侧下拉菜单选择「自定义」配置你的 API Key');
        }

        const modelName = modelInfo.model === 'deepseek-v3' ? 
            MODEL_CONFIG.DEEPSEEK.MODELS.V3 : 
            MODEL_CONFIG.DEEPSEEK.MODELS.R1;

        try {
            const response = await fetch(`${MODEL_CONFIG.DEEPSEEK.BASE_URL}/chat/completions`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${API_CONFIG.DEEPSEEK_API_KEY}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    model: modelName,
                    messages: [
                        {
                            role: 'system',
                            content: API_CONFIG.SYSTEM_MESSAGE.content
                        },
                        {
                            role: 'user',
                            content: message
                        }
                    ],
                    stream: true,
                    stream_options:{
                        include_usage: true
                    }
                })
            });

            if (!response.ok) {
                const errorData = await response.json();
                console.error('DeepSeek API 错误:', errorData);
                throw new Error(`API调用失败: ${errorData.error?.message || '未知错误'}`);
            }

            // 处理流式响应
            const reader = response.body.getReader();
            const decoder = new TextDecoder('utf-8');
            let result = '';
            promptOutput.textContent = '';
            const processStream = async () => {
                while (true) {
                    const { done, value } = await reader.read();
                    if (done) break;
                    try {
                        const chunk = decoder.decode(value, { stream: true });
                        const lines = chunk.split('\n').filter(line => line.trim() !== '');
                        for (const line of lines) {
                            if (line.startsWith("data: ")) {
                                const data = line.slice(6).trim();
                                console.log(data);
                                if (data === "[DONE]") return result;
                                try {
                                    const parsedData = JSON.parse(data);
                                    // const content = parsedData.choices?.[0]?.delta?.content || ''; // 换成这个可以去掉思维链
                                    const content = parsedData.choices?.[0]?.delta?.content || parsedData.choices?.[0]?.delta?.reasoning_content || '';
                                    result += content;
                                    promptOutput.textContent += content;
                                    promptOutput.scrollTop = promptOutput.scrollHeight;
                                } catch { }
                            }
                        }
                    } catch { }
                }
            };
            return processStream();
        } catch (error) {
            throw error;
        }
    }
    
    return mockApiCall(message, model);
}

document.addEventListener('DOMContentLoaded', () => {
    // 初始化卡片管理功能
    initializeCardManagement();
    // 初始化模型选择器
    initializeModelSelector();
    
    // 添加导出连接记录按钮的事件处理
    const exportConnectionsButton = document.getElementById('export-connections-button');
    if (exportConnectionsButton) {
        // 先移除可能存在的旧事件监听器
        exportConnectionsButton.removeEventListener('click', exportConnectionsHandler);
        // 添加新的事件监听器
        exportConnectionsButton.addEventListener('click', exportConnectionsHandler);
    }

    // 添加导出编辑记录按钮的事件处理
    const exportEditsButton = document.getElementById('export-edits-button');
    if (exportEditsButton) {
        // 先移除可能存在的旧事件监听器
        exportEditsButton.removeEventListener('click', exportEditsHandler);
        // 添加新的事件监听器
        exportEditsButton.addEventListener('click', exportEditsHandler);
    }
});

// 修改 PromptCardManager 类中的 selectCard 函数
function selectCard(cardId) {
    if (!cardId) return;

    // 如果点击的是当前已选中的卡片，则取消选中
    if (this.selectedCard?.id === cardId) {
        this.selectedCard = null;
        document.querySelectorAll('.prompt-card').forEach(card => {
            card.classList.remove('selected');
        });
        if (this.onCardSelected) {
            this.onCardSelected(null);
        }
        return;
    }

    const allCards = this.container.querySelectorAll('.prompt-card');
    allCards.forEach(card => card.classList.remove('selected'));

    this.selectedCard = null;

    const cardElement = document.getElementById(cardId);
    if (cardElement) {
        const card = this.cards.get(cardId);
        if (card) {
            cardElement.classList.add('selected');
            this.selectedCard = card;
        }
    }
    
    if (this.onCardSelected) {
        this.onCardSelected(this.selectedCard);
    }
} 















