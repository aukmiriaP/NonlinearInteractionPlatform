# 层次化ID系统实现文档

## 概述

本文档记录了实验平台中层次化ID命名系统的完整实现，包括设计思路、技术实现和使用说明。

## 背景

### 原始问题
- 组合卡片缺乏独立ID，导致连接记录显示个别卡片ID而非统一链ID
- 实验提交生成的子卡片缺乏与父卡片的关联关系
- ID命名缺乏层次结构，难以追踪卡片的生成关系

### 解决方案
实现层次化ID命名系统，支持：
1. 父子关系追踪
2. 组合卡片统一ID
3. 简洁的子卡片命名
4. 向后兼容性

## ID命名规则

### 1. 手动创建的卡片
- **格式**: `text_card_X` (X为简单整数)
- **示例**: `text_card_1`, `text_card_2`, `text_card_3`
- **说明**: 继续使用原有的简单整数ID系统

### 2. 组合卡片（链式卡片）
- **格式**: `text_card_X_(Y, Z, ...)` 
- **示例**: `text_card_4_(1, 2, 3)`
- **说明**: X为新分配的基础ID，括号内为组成卡片的ID

### 3. 单个卡片的子卡片
- **格式**: `text_card_X.Y`
- **示例**: `text_card_1.1`, `text_card_1.2`
- **说明**: X为父卡片ID，Y为子卡片序号

### 4. 组合卡片的子卡片（优化后）
- **格式**: `text_card_X.Y` (简化格式)
- **示例**: `text_card_4.1`, `text_card_4.2`
- **说明**: 不携带组件信息，保持简洁性

### 5. 多层嵌套
- **格式**: `text_card_X.Y.Z`
- **示例**: `text_card_1.1.1`, `text_card_1.1.2`
- **说明**: 支持多层父子关系

## 技术实现

### 核心文件

#### 1. `js/hierarchicalIdManager.js`
**新增文件** - 层次化ID管理器

**主要功能**:
- ID格式解析和验证
- 层次化ID生成
- 父子关系追踪
- 基础计数器管理

**核心方法**:
```javascript
// ID解析
parseId(cardId) // 解析ID格式，返回结构信息

// ID生成
generateChildId(parentCardId) // 生成子卡片ID
generateManualId(maxExistingId) // 生成手动创建卡片ID
generateCombinedId(componentIds, maxExistingId) // 生成组合卡片ID

// 关系管理
getParentId(cardId) // 获取父卡片ID
getChildIds(cardId) // 获取子卡片ID列表
```

#### 2. `js/markdownHandler.js`
**修改内容**:
- 导入层次化ID管理器
- 修改`createCard()`方法支持父卡片参数
- 添加层次化ID初始化逻辑

**关键修改**:
```javascript
// 新的createCard方法签名
createCard(text = '', index = 0, color = null, parentCardId = null)

// 根据是否有父卡片决定ID生成方式
if (parentCardId) {
    cardId = hierarchicalIdManager.generateChildId(parentCardId);
} else {
    cardId = hierarchicalIdManager.generateManualId(this.maxTextCardId);
}
```

#### 3. `script.js`
**修改内容**:
- 导入层次化ID管理器
- 修改实验提交逻辑，创建子卡片时传入父卡片ID
- 更新ID初始化逻辑

**关键修改**:
```javascript
// 实验提交时创建子卡片
const parentCardId = textCardId; // 使用确定的textCardId
const newCard = markdownHandler.createCard(response, 0, null, parentCardId);
```

#### 4. `js/connectionManager.js`
**修改内容**:
- 更新`generateChainId()`方法使用层次化ID管理器
- 支持复杂层次结构的组合ID生成

**关键修改**:
```javascript
// 使用层次化ID管理器生成组合ID
if (window.hierarchicalIdManager) {
    const maxId = window.markdownHandler ? window.markdownHandler.maxTextCardId : 0;
    newChainId = window.hierarchicalIdManager.generateCombinedId(componentIds, maxId);
}
```

## 数据结构

### 父子关系映射
```javascript
// parentChildMap: Map<parentId, parentData>
parentData = {
    childCards: Set<childId>,     // 子卡片ID集合
    childCounter: number,         // 子卡片计数器
    isManuallyCreated: boolean,   // 是否手动创建
    isCombined: boolean,          // 是否为组合卡片
    components: Array<string>     // 组件ID数组（仅组合卡片）
}

// childParentMap: Map<childId, parentId>
// 子卡片到父卡片的反向映射
```

## 使用场景

### 1. 手动创建卡片
用户点击"+"按钮创建新卡片时，系统自动分配简单整数ID。

### 2. 实验提交生成子卡片
当用户提交实验时：
1. 系统识别源卡片ID（可能是单个卡片或组合卡片）
2. 调用`markdownHandler.createCard()`并传入父卡片ID
3. 生成对应的层次化子卡片ID

### 3. 链式卡片创建
当用户连接多个卡片形成链时：
1. 系统调用`connectionManager.generateChainId()`
2. 生成包含所有组件ID的组合ID
3. 记录组合关系

## 优化历程

### 初始版本问题
组合卡片的子卡片ID过于复杂：
```
text_card_8_(5.1_(1.1, 2.1, 3.1_(1, 2)), 7)
```

### 优化后版本
简化组合卡片的子卡片ID：
```
text_card_8.1  // 简洁易读
```

**优化原理**：
- 子卡片不再携带父卡片的组件信息
- 通过父子关系映射仍可追踪来源
- 大大提高ID可读性

## 向后兼容性

### 现有功能保持不变
- 原有的简单整数ID继续有效
- 现有卡片的ID不会改变
- 导入/导出功能正常工作

### 渐进式升级
- 新创建的卡片使用新的ID规则
- 现有卡片在系统初始化时被正确识别
- 混合ID格式可以共存

## 调试和监控

### 控制台日志
系统提供详细的调试日志：
```javascript
[HierarchicalID] Manager initialized
[HierarchicalID] Generated manual ID: text_card_3
[HierarchicalID] Generated child ID: text_card_1.1 (simplified format)
[ExperimentSubmit] Created child card: text_card_1.1 for parent: text_card_1
```

### 状态导出
可通过`hierarchicalIdManager.exportState()`查看当前状态：
```javascript
{
    baseCounter: 5,
    parentChildMap: {...},
    childParentMap: {...}
}
```

## 测试验证

### 测试场景
1. **手动创建卡片**: 验证简单整数ID生成
2. **单卡片提交**: 验证层次化子卡片ID生成
3. **组合卡片提交**: 验证简化的子卡片ID生成
4. **导出记录**: 验证ID在连接记录中的正确性

### 预期结果
- 手动创建: `text_card_X`
- 单卡片子卡片: `text_card_X.Y`
- 组合卡片: `text_card_X_(Y, Z, ...)`
- 组合卡片子卡片: `text_card_X.Y` (简化格式)

## 未来扩展

### 可能的改进方向
1. **ID压缩**: 对于深层嵌套，考虑ID压缩算法
2. **批量操作**: 支持批量创建子卡片
3. **ID别名**: 为复杂ID提供可读别名
4. **关系可视化**: 在UI中显示父子关系

### 注意事项
- 修改ID生成逻辑时需要考虑向后兼容性
- 大量嵌套可能导致ID过长，需要监控性能
- 父子关系映射需要在卡片删除时正确清理

## 总结

层次化ID系统成功解决了原有的ID管理问题，提供了：
- ✅ 清晰的父子关系追踪
- ✅ 简洁易读的ID格式
- ✅ 完整的向后兼容性
- ✅ 灵活的扩展能力

该系统为实验平台的卡片管理提供了坚实的基础，支持复杂的实验流程和数据追踪需求。
