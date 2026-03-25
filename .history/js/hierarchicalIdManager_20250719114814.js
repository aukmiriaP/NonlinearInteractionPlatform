/**
 * 层次化ID管理器
 * 负责管理卡片的层次化ID生成、解析和父子关系追踪
 */

export class HierarchicalIdManager {
    constructor() {
        // 父子关系映射：parentId -> { childCards: Set, childCounter: number, isManuallyCreated: boolean }
        this.parentChildMap = new Map();
        
        // 子父关系映射：childId -> parentId
        this.childParentMap = new Map();
        
        // 基础计数器（用于手动创建的卡片和新的基础ID）
        this.baseCounter = 0;
        
        console.log('[HierarchicalID] Manager initialized');
    }

    /**
     * 解析ID格式，返回ID的结构信息
     * @param {string} cardId - 卡片ID
     * @returns {Object} 解析结果
     */
    parseId(cardId) {
        if (!cardId || !cardId.startsWith('text_card_')) {
            return { isValid: false };
        }

        const idPart = cardId.replace('text_card_', '');
        
        // 检查是否为组合卡片格式：X_(Y, Z, ...)
        const combinedMatch = idPart.match(/^(\d+(?:\.\d+)*)_\((.+)\)$/);
        if (combinedMatch) {
            const baseId = combinedMatch[1];
            const components = combinedMatch[2].split(',').map(s => s.trim());
            return {
                isValid: true,
                type: 'combined',
                baseId: baseId,
                components: components,
                isHierarchical: baseId.includes('.'),
                fullId: cardId
            };
        }

        // 检查是否为层次化ID格式：X.Y.Z
        if (idPart.includes('.')) {
            const parts = idPart.split('.');
            const baseId = parts[0];
            const hierarchyPath = parts.slice(1);
            return {
                isValid: true,
                type: 'hierarchical',
                baseId: baseId,
                hierarchyPath: hierarchyPath,
                depth: hierarchyPath.length,
                fullId: cardId
            };
        }

        // 简单整数ID格式：X
        if (/^\d+$/.test(idPart)) {
            return {
                isValid: true,
                type: 'simple',
                baseId: idPart,
                fullId: cardId
            };
        }

        return { isValid: false };
    }

    /**
     * 生成子卡片ID
     * @param {string} parentCardId - 父卡片ID
     * @returns {string} 新的子卡片ID
     */
    generateChildId(parentCardId) {
        console.log('[HierarchicalID] Generating child ID for parent:', parentCardId);

        const parsedParent = this.parseId(parentCardId);
        if (!parsedParent.isValid) {
            console.error('[HierarchicalID] Invalid parent ID:', parentCardId);
            return null;
        }

        // 获取或创建父卡片的子卡片记录
        if (!this.parentChildMap.has(parentCardId)) {
            this.parentChildMap.set(parentCardId, {
                childCards: new Set(),
                childCounter: 0,
                isManuallyCreated: false
            });
        }

        const parentData = this.parentChildMap.get(parentCardId);
        parentData.childCounter++;

        let newChildId;

        if (parsedParent.type === 'combined') {
            // 组合卡片的子卡片：text_card_3_(1, 2) -> text_card_3.1 (简化，不携带组件信息)
            const newHierarchyId = `${parsedParent.baseId}.${parentData.childCounter}`;
            newChildId = `text_card_${newHierarchyId}`;
        } else {
            // 单个卡片的子卡片：text_card_1 -> text_card_1.1
            const newHierarchyId = parsedParent.type === 'hierarchical'
                ? `${parsedParent.baseId}.${parsedParent.hierarchyPath.join('.')}.${parentData.childCounter}`
                : `${parsedParent.baseId}.${parentData.childCounter}`;
            newChildId = `text_card_${newHierarchyId}`;
        }

        // 记录父子关系
        parentData.childCards.add(newChildId);
        this.childParentMap.set(newChildId, parentCardId);

        console.log('[HierarchicalID] Generated child ID:', newChildId, '(simplified format)');
        return newChildId;
    }

    /**
     * 生成手动创建卡片的ID（简单整数格式）
     * @param {number} maxExistingId - 当前最大的基础ID
     * @returns {string} 新的卡片ID
     */
    generateManualId(maxExistingId) {
        this.baseCounter = Math.max(this.baseCounter, maxExistingId) + 1;
        const newId = `text_card_${this.baseCounter}`;
        
        // 标记为手动创建
        this.parentChildMap.set(newId, {
            childCards: new Set(),
            childCounter: 0,
            isManuallyCreated: true
        });
        
        console.log('[HierarchicalID] Generated manual ID:', newId);
        return newId;
    }

    /**
     * 查找现有的组合卡片ID（基于相同的组件组合）
     * @param {Array} componentIds - 组成卡片的ID数组
     * @returns {string|null} 现有的组合卡片ID，如果不存在则返回null
     */
    findExistingCombinedId(componentIds) {
        if (!componentIds || componentIds.length === 0) {
            return null;
        }

        // 提取组件的ID数字部分并排序（确保顺序一致）
        const components = componentIds.map(id => {
            if (id.startsWith('text_card_')) {
                return id.replace('text_card_', '');
            }
            return id;
        }).sort();

        // 遍历所有已存在的组合卡片，查找相同的组件组合
        for (const [existingId, data] of this.parentChildMap.entries()) {
            if (data.isCombined && data.components) {
                const existingComponents = [...data.components].sort();
                if (existingComponents.length === components.length &&
                    existingComponents.every((comp, index) => comp === components[index])) {
                    console.log('[HierarchicalID] Found existing combined ID:', existingId, 'for components:', componentIds);
                    return existingId;
                }
            }
        }

        return null;
    }

    /**
     * 生成组合卡片ID（用于链式卡片）
     * @param {Array} componentIds - 组成卡片的ID数组
     * @param {number} maxExistingId - 当前最大的基础ID
     * @returns {string} 新的组合卡片ID
     */
    generateCombinedId(componentIds, maxExistingId) {
        if (!componentIds || componentIds.length === 0) {
            return null;
        }

        // 首先检查是否已经存在相同组件组合的ID
        const existingId = this.findExistingCombinedId(componentIds);
        if (existingId) {
            return existingId;
        }

        // 提取组件的ID数字部分
        const components = componentIds.map(id => {
            if (id.startsWith('text_card_')) {
                return id.replace('text_card_', '');
            }
            return id;
        });

        this.baseCounter = Math.max(this.baseCounter, maxExistingId) + 1;
        const newId = `text_card_${this.baseCounter}_(${components.join(', ')})`;

        // 记录组合卡片信息
        this.parentChildMap.set(newId, {
            childCards: new Set(),
            childCounter: 0,
            isManuallyCreated: false,
            isCombined: true,
            components: components
        });

        console.log('[HierarchicalID] Generated new combined ID:', newId);
        return newId;
    }

    /**
     * 获取卡片的父卡片ID
     * @param {string} cardId - 卡片ID
     * @returns {string|null} 父卡片ID
     */
    getParentId(cardId) {
        return this.childParentMap.get(cardId) || null;
    }

    /**
     * 获取卡片的所有子卡片ID
     * @param {string} cardId - 卡片ID
     * @returns {Array} 子卡片ID数组
     */
    getChildIds(cardId) {
        const parentData = this.parentChildMap.get(cardId);
        return parentData ? Array.from(parentData.childCards) : [];
    }

    /**
     * 检查卡片是否为手动创建
     * @param {string} cardId - 卡片ID
     * @returns {boolean} 是否为手动创建
     */
    isManuallyCreated(cardId) {
        const parentData = this.parentChildMap.get(cardId);
        return parentData ? parentData.isManuallyCreated : false;
    }

    /**
     * 更新基础计数器
     * @param {number} newMax - 新的最大值
     */
    updateBaseCounter(newMax) {
        this.baseCounter = Math.max(this.baseCounter, newMax);
        console.log('[HierarchicalID] Updated base counter to:', this.baseCounter);
    }

    /**
     * 从现有卡片初始化ID管理器
     * @param {Array} existingCards - 现有卡片元素数组
     */
    initializeFromExistingCards(existingCards) {
        console.log('[HierarchicalID] Initializing from existing cards:', existingCards.length);
        
        let maxBaseId = 0;
        const allIds = [];

        // 收集所有ID并找到最大基础ID
        existingCards.forEach(card => {
            const cardId = card.dataset.cardId;
            if (cardId) {
                allIds.push(cardId);
                const parsed = this.parseId(cardId);
                if (parsed.isValid) {
                    const baseIdNum = parseInt(parsed.baseId);
                    if (!isNaN(baseIdNum)) {
                        maxBaseId = Math.max(maxBaseId, baseIdNum);
                    }
                }
            }
        });

        this.updateBaseCounter(maxBaseId);

        // 分析父子关系
        allIds.forEach(cardId => {
            const parsed = this.parseId(cardId);
            if (parsed.isValid && parsed.type === 'hierarchical') {
                // 构建父子关系
                const parentId = `text_card_${parsed.baseId}`;
                if (!this.parentChildMap.has(parentId)) {
                    this.parentChildMap.set(parentId, {
                        childCards: new Set(),
                        childCounter: 0,
                        isManuallyCreated: false
                    });
                }
                
                const parentData = this.parentChildMap.get(parentId);
                parentData.childCards.add(cardId);
                this.childParentMap.set(cardId, parentId);
                
                // 更新子卡片计数器
                const lastHierarchyNum = parseInt(parsed.hierarchyPath[parsed.hierarchyPath.length - 1]);
                if (!isNaN(lastHierarchyNum)) {
                    parentData.childCounter = Math.max(parentData.childCounter, lastHierarchyNum);
                }
            }
        });

        console.log('[HierarchicalID] Initialization complete. Base counter:', this.baseCounter);
        console.log('[HierarchicalID] Parent-child relationships:', this.parentChildMap.size);
    }

    /**
     * 导出当前状态（用于调试）
     * @returns {Object} 当前状态
     */
    exportState() {
        return {
            baseCounter: this.baseCounter,
            parentChildMap: Object.fromEntries(
                Array.from(this.parentChildMap.entries()).map(([key, value]) => [
                    key, 
                    {
                        ...value,
                        childCards: Array.from(value.childCards)
                    }
                ])
            ),
            childParentMap: Object.fromEntries(this.childParentMap)
        };
    }
}

// 创建全局实例
window.hierarchicalIdManager = new HierarchicalIdManager();

export default window.hierarchicalIdManager;
