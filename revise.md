# 修改记录 - 2025年7月2日至7月3日

## 概述
本次修改涵盖了实验平台的多个重要功能：提示词卡片拖拽优化、回收站功能实现、Markdown渲染支持、以及多项用户体验改进。这些修改显著提升了平台的功能完整性和用户交互体验。

## 修改详情

## 2025年7月2日 - 提示词卡片拖拽优化

### 1. 提示词卡片拖拽区域限制 ✅
**问题描述：** 提示词卡片整个区域都可以拖拽，导致与连接端口操作产生冲突。

**解决方案：** 
- 限制拖拽操作仅在标题区域（`h3`元素）有效
- 使用标志变量 `isDragAllowed` 在 `mousedown` 事件中记录拖拽权限
- 在 `dragstart` 事件中检查标志变量决定是否允许拖拽

**修改文件：**
- `js/promptCard.js` - `setupDragHandlers()` 方法
- `styles/components/cards.css` - 添加拖拽区域样式

**关键代码：**
```javascript
// 在mousedown事件中设置标志
if (isClickingTitle) {
    this.element.setAttribute('draggable', 'true');
    this.isDragAllowed = true;
} else {
    this.element.setAttribute('draggable', 'false');
    this.isDragAllowed = false;
}

// 在dragstart事件中检查标志
if (!this.isDragAllowed) {
    e.preventDefault();
    return;
}
```

### 2. 视觉反馈优化 ✅
**问题描述：** 用户反馈标题区域的悬停背景效果过于多余。

**解决方案：** 
- 删除标题区域的悬停背景色效果
- 保留拖拽光标（`cursor: move`）作为唯一的视觉反馈

**修改文件：**
- `styles/components/cards.css`

**修改内容：**
```css
/* 删除了以下样式 */
.prompt-card h3:hover {
    background-color: rgba(0, 123, 255, 0.1);
}
```

### 3. 拖拽排序逻辑修复 ✅
**问题描述：** 提示词卡片无法拖拽到最后位置，只能拖拽到中间和首位。

**解决方案：** 
- 重写 `getClosestCard` 方法为 `getInsertPosition` 方法
- 改进插入位置判断逻辑，支持插入到容器末尾
- 修改 `dragover` 和 `drop` 事件处理逻辑

**修改文件：**
- `js/promptCard.js` - `getInsertPosition()` 方法

**关键代码：**
```javascript
getInsertPosition(y) {
    const cards = [...this.container.querySelectorAll('.prompt-card:not(.dragging)')];
    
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
```

### 4. 选中数量反馈优化 ✅
**问题描述：** 多个提示词卡片选中时，提交按钮显示的括号内容（如"提交(3)"）用户不明白含义。

**解决方案：** 
- 将显示格式从 `提交(${count})` 改为 `提交(已选择${count}个提示词)`
- 提供更清晰的文本说明

**修改文件：**
- `script.js` - 卡片选择回调函数

**修改内容：**
```javascript
// 修改前
submitButton.textContent = `提交(${count})`;

// 修改后  
submitButton.textContent = `提交(已选择${count}个提示词)`;
```

## 技术要点

### 拖拽事件处理优化
- **问题根因：** HTML5拖拽API中，`dragstart` 事件的 `e.target` 通常指向整个可拖拽元素，而不是实际被点击的子元素
- **解决策略：** 使用标志变量在 `mousedown` 阶段记录拖拽权限，避免在 `dragstart` 中进行复杂的目标检测

### 插入位置算法改进
- **原算法问题：** 只考虑鼠标位置在卡片上方的情况（`offset < 0`）
- **新算法优势：** 遍历所有卡片，基于卡片中心点判断插入位置，支持末尾插入

### 用户体验提升
- **视觉反馈简化：** 减少不必要的视觉效果，保持界面简洁
- **文本说明优化：** 提供更明确的状态反馈信息

## 测试验证

### 拖拽功能测试
- [x] 标题区域可以正常拖拽卡片
- [x] 内容区域无法拖拽
- [x] 连接端口操作不会触发卡片拖拽
- [x] 可以拖拽到任意位置（包括末尾）

### 选中反馈测试
- [x] 选中1个卡片：显示"提交"
- [x] 选中多个卡片：显示"提交(已选择X个提示词)"
- [x] 取消选中：按钮禁用并恢复"提交"文本

## 2025年7月3日 - 回收站功能与Markdown渲染

### 5. 回收站功能实现 ✅
**问题描述：** 平台缺少删除卡片的恢复机制，用户误删后无法找回。

**解决方案：**
- 实现完整的回收站系统，支持提示词卡片和文本卡片的删除与恢复
- 采用右侧边栏设计，支持拖拽恢复操作
- 保持原始ID不变，确保恢复后的卡片与删除前完全一致

**新增文件：**
- `js/recycleBin.js` - 回收站管理器
- `styles/components/recycle-bin.css` - 回收站样式

**修改文件：**
- `index.html` - 添加回收站容器和样式引用
- `js/promptCard.js` - 集成删除到回收站功能
- `js/markdownHandler.js` - 集成删除到回收站功能

**核心功能：**
```javascript
class RecycleBinManager {
    addPromptCard(cardId, cardData) { /* 添加提示词卡片到回收站 */ }
    addTextCard(cardId, cardData) { /* 添加文本卡片到回收站 */ }
    restorePromptCard(cardId) { /* 恢复提示词卡片 */ }
    restoreTextCard(cardId) { /* 恢复文本卡片 */ }
}
```

### 6. 回收站UI优化 ✅
**问题描述：** 回收站界面需要与主界面保持一致性，提升用户体验。

**解决方案：**
- 统一按钮样式，使用基础类 `.floating-button`
- 隐藏技术ID显示，界面更简洁
- 移除斜体样式，统一左边框效果
- 添加伪标题行，优化按钮布局

**修改内容：**
- 按钮样式统一：`.restore-btn` 继承 `.floating-button` 样式
- 空状态消息：移除 `font-style: italic`
- 左边框统一：提示词和文本卡片都使用 `var(--color-secondary)`
- 布局优化：添加 `.card-header` 结构，防止按钮与内容重叠

### 7. 连接端口图标修复 ✅
**问题描述：** 文本卡片从回收站恢复后，连接端口的SVG图标显示异常。

**解决方案：**
- 统一连接端口的SVG路径定义
- 确保恢复卡片时使用与新建卡片相同的图标代码
- 修复插座和插头图标的一致性问题

**修改文件：**
- `js/markdownHandler.js` - `restoreCard()` 方法中的SVG图标代码

### 8. Markdown渲染支持 ✅
**问题描述：** 文本卡片中的星号等Markdown语法显示为原始文本，影响阅读体验。

**解决方案：**
- 集成marked.js库，实现Markdown到HTML的转换
- 创建专用的MarkdownRenderer类，支持安全渲染
- 智能检测Markdown语法，只对包含语法的文本进行渲染
- 支持粗体、斜体、代码、标题、列表等常用Markdown语法

**新增文件：**
- `js/markdownRenderer.js` - Markdown渲染器
- `styles/components/markdown.css` - Markdown样式

**修改文件：**
- `index.html` - 添加marked.js库和样式引用
- `js/markdownHandler.js` - 集成Markdown渲染到文本卡片
- `js/recycleBin.js` - 回收站中也支持Markdown渲染

**核心功能：**
```javascript
class MarkdownRenderer {
    hasMarkdownSyntax(text) { /* 检测Markdown语法 */ }
    renderToHtml(text) { /* 转换为HTML */ }
    renderToTextCard(text, contentElement) { /* 渲染到文本卡片 */ }
}
```

### 9. 回收站滚轮预览功能 ✅
**问题描述：** 回收站中长文本卡片内容被截断，无法查看完整内容。

**解决方案：**
- 实现鼠标悬停时的滚轮预览功能
- 隐藏滚动条，保持界面美观
- 智能检测内容溢出，只在需要时启用滚动
- 鼠标离开时自动重置到顶部

**修改文件：**
- `js/recycleBin.js` - 添加 `addScrollPreview()` 方法
- `styles/components/recycle-bin.css` - 添加滚动支持和隐藏滚动条

**技术实现：**
```javascript
addScrollPreview(cardElement) {
    // 检查内容溢出
    const checkOverflow = () => contentElement.scrollHeight > contentElement.clientHeight;

    // 鼠标进入：启用滚动
    // 鼠标离开：重置位置
    // 滚轮事件：平滑滚动
}
```

### 10. Markdown格式保持修复 ✅
**问题描述：** 包含Markdown格式的文本卡片删除并恢复后，格式丢失。

**解决方案：**
- 修复删除时的内容保存逻辑，使用原始Markdown内容而非渲染后的文本
- 在编辑完成后重新应用Markdown渲染
- 确保整个删除-恢复流程中Markdown格式的完整性

**修改文件：**
- `js/markdownHandler.js` - 修复删除和编辑逻辑

**关键修复：**
```javascript
// 删除时保存原始内容
content: card.dataset.lastContent || card.querySelector('.card-content').textContent

// 编辑后重新渲染
if (window.markdownRenderer) {
    window.markdownRenderer.renderToTextCard(newContent, content);
}
```

### 11. 操作记录整合优化 ✅
**问题描述：** 卡片的删除和恢复操作没有包含在"导出连接记录"功能中，操作记录分散。

**解决方案：**
- 将删除和恢复操作记录集成到导出功能中
- 合并连接记录和编辑记录，提供统一的操作记录导出
- 按时间顺序排序所有操作，便于分析操作流程
- 更新按钮名称为"导出操作记录"，更准确反映功能

**修改文件：**
- `script.js` - 修改导出连接记录功能，集成编辑记录
- `index.html` - 更新按钮文本
- `js/markdownHandler.js` - 添加文本卡片恢复操作记录

**核心功能：**
```javascript
// 合并连接记录和编辑记录
const allLogs = [...connectionLogs, ...editLogs].sort((a, b) =>
    new Date(a.timestamp) - new Date(b.timestamp)
);

// 导出格式包含分类统计
{
    totalRecords: allLogs.length,
    connectionRecords: connectionLogs.length,
    cardOperationRecords: editLogs.length,
    logs: allLogs
}
```

**记录类型：**
- **连接操作**：connect, disconnect
- **卡片操作**：create, edit, delete, restore

### 12. 文本卡片删除记录修复 ✅
**问题描述：** 文本卡片的删除操作没有被记录到编辑日志中，导致导出的操作记录中只有恢复记录，缺少删除记录。

**解决方案：**
- 为文本卡片的两个删除操作位置都添加删除记录功能
- 确保删除操作与恢复操作都被完整记录
- 保持与提示词卡片删除记录的一致性

**修改文件：**
- `js/markdownHandler.js` - 在 `createCard` 和 `restoreCard` 方法的删除操作中添加记录

**修复内容：**
```javascript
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
```

**验证结果：** 现在文本卡片的删除和恢复操作都会被正确记录到操作日志中。

### 13. 导出按钮优化 ✅
**问题描述：** "导出操作记录"功能已经包含了"导出编辑记录"的所有内容，后者变得冗余。

**解决方案：**
- 隐藏"导出编辑记录"按钮，避免功能重复
- 保留"导出操作记录"作为统一的操作记录导出入口
- 简化用户界面，减少混淆

**修改文件：**
- `index.html` - 为"导出编辑记录"按钮添加 `style="display: none;"`

**修改内容：**
```html
<!-- 修改前 -->
<button id="export-edits-button" class="button">导出编辑记录</button>

<!-- 修改后 -->
<button id="export-edits-button" class="button" style="display: none;">导出编辑记录</button>
```

**优化效果：** 用户现在只需要使用"导出操作记录"即可获得完整的操作历史，界面更简洁。

### 14. 文本卡片收起展开功能 ✅
**问题描述：** 用户希望能够收起满意的文本卡片内容，只显示前两行，以节省屏幕空间。

**解决方案：**
- 在文本卡片底部中间添加收起/展开按钮，与左侧插头对齐
- 收起状态显示向上三角形，展开状态显示向下三角形
- 收起时只显示前两行内容，底部添加渐变遮罩效果
- 支持在连接状态下进行收起/展开操作
- 状态在删除恢复过程中保持

**修改文件：**
- `styles/components/cards.css` - 添加收起/展开按钮样式和收起状态样式
- `js/markdownHandler.js` - 实现收起/展开功能和状态管理
- `js/recycleBin.js` - 支持收起状态的保存和恢复

**核心功能：**
```javascript
// 切换收起/展开状态
toggleCardCollapse(card) {
    const isCollapsed = card.classList.contains('collapsed');
    if (isCollapsed) {
        card.classList.remove('collapsed');
        // 更新按钮图标为向下三角
    } else {
        card.classList.add('collapsed');
        // 更新按钮图标为向上三角
    }
    // 更新连接线位置
}
```

**样式特性：**
- 按钮位置：底部中间，与左侧插头对齐
- 收起效果：最大高度3em（约两行），底部渐变遮罩
- 悬停效果：按钮放大1.1倍，增强交互反馈
- 图标切换：向上/向下三角形，清晰表示状态

**兼容性保证：**
- 连接状态下可正常收起/展开
- 拖拽操作不影响收起状态
- 删除恢复后状态保持
- 编辑功能正常工作

### 15. 收起展开功能逻辑修复 ✅
**问题描述：** 收起展开功能的图标显示逻辑错误，默认状态显示向下箭头，但应该显示向上箭头表示可收起。

**解决方案：**
- 修正图标显示逻辑：展开状态显示向上箭头（▲），收起状态显示向下箭头（▼）
- 修复默认状态：新建卡片默认为展开状态，显示向上箭头
- 修正状态切换逻辑：确保图标与实际状态一致
- 更新CSS注释，明确图标含义

**修改文件：**
- `js/markdownHandler.js` - 修复默认图标状态和切换逻辑
- `styles/components/cards.css` - 更新CSS注释，明确图标含义

**修复内容：**
```javascript
// 修复前：默认显示向下箭头（错误）
collapseToggle.innerHTML = '<div class="triangle down"></div>';

// 修复后：默认显示向上箭头（正确）
collapseToggle.innerHTML = '<div class="triangle up"></div>';

// 修复状态切换逻辑
if (isCollapsed) {
    // 展开时显示向上箭头（表示可收起）
    triangleIcon.className = 'triangle up';
} else {
    // 收起时显示向下箭头（表示可展开）
    triangleIcon.className = 'triangle down';
}
```

**逻辑说明：**
- **向上箭头（▲）**：展开状态，表示"点击可收起"
- **向下箭头（▼）**：收起状态，表示"点击可展开"

### 16. 收起功能CSS样式修复 ✅
**问题描述：** 收起功能的图标逻辑已修复，但实际收起效果不工作，点击收起按钮后只显示白色底部而不是收起内容到两行。

**解决方案：**
- 修复CSS样式优先级问题：`.paragraph-card .card-content` 的 `min-height: 100%` 覆盖了收起状态的 `max-height: 3em`
- 在收起状态下明确设置 `min-height: auto` 来覆盖默认的最小高度限制
- 确保收起状态的样式能够正确应用

**修改文件：**
- `styles/components/cards.css` - 修复收起状态的CSS样式优先级问题

**修复内容：**
```css
/* 修复前：缺少min-height覆盖 */
.paragraph-card.collapsed .card-content {
    max-height: 3em;
    overflow: hidden;
    position: relative;
}

/* 修复后：添加min-height覆盖 */
.paragraph-card.collapsed .card-content {
    max-height: 3em; /* 大约两行的高度 */
    min-height: auto; /* 覆盖默认的min-height: 100% */
    overflow: hidden;
    position: relative;
}
```

**问题根因：** CSS选择器优先级冲突，默认的 `.paragraph-card .card-content` 样式中的 `min-height: 100%` 阻止了内容收起到指定高度。

### 17. 收起功能卡片尺寸修复 ✅
**问题描述：** 收起功能虽然限制了内容显示，但卡片整体大小没有改变，仍然保持原来的高度，并且有不需要的白色遮罩效果。

**解决方案：**
- 移除白色渐变遮罩：删除 `::after` 伪元素的白色遮罩效果
- 修复卡片高度：覆盖默认的固定高度 `height: 150px`，让收起状态下卡片高度自适应内容
- 禁用收起状态下的尺寸调整功能，避免用户误操作

**修改文件：**
- `styles/components/cards.css` - 移除白色遮罩，修复卡片高度设置

**修复内容：**
```css
/* 移除白色遮罩 */
/* 删除了 .paragraph-card.collapsed .card-content::after 整个规则 */

/* 修复卡片高度 */
.paragraph-card.collapsed {
    min-height: auto;
    height: auto !important; /* 覆盖默认的固定高度150px */
    max-height: calc(3em + 80px); /* 内容高度 + padding + 按钮空间 */
    resize: none; /* 收起状态下禁用调整大小 */
}
```

**修复效果：**
- 收起后卡片高度自动缩小到只容纳两行文字
- 移除了白色渐变遮罩，内容直接截断显示
- 收起状态下禁用拖拽调整大小功能
- 展开时恢复正常的可调整大小功能

### 18. 收起状态删除按钮可点击性修复 ✅
**问题描述：** 收起状态下，鼠标移至删除按钮时光标显示为竖线（文本编辑光标），无法点击删除按钮。

**解决方案：**
- 提高删除按钮的z-index层级，确保它在所有内容之上
- 在收起状态下为内容区域添加右边距，避免覆盖删除按钮区域
- 确保按钮的点击区域不被内容区域的文本光标样式覆盖

**修改文件：**
- `styles/components/cards.css` - 修复删除按钮的层级和位置问题

**修复内容：**
```css
/* 提高删除按钮层级 */
.card-actions {
    /* 其他样式... */
    z-index: 20; /* 确保按钮在所有内容之上 */
}

/* 收起状态下为删除按钮留出空间 */
.paragraph-card.collapsed .card-content {
    /* 其他样式... */
    margin-right: 30px; /* 为删除按钮留出空间 */
}
```

**问题根因：**
- `.card-content` 元素的 `cursor: text` 样式覆盖了删除按钮区域
- 删除按钮缺少足够高的z-index层级
- 收起状态下内容区域与按钮区域重叠

### 19. 链式连接容器自动调整修复 ✅
**问题描述：** 在链式连接中，当卡片收起或展开时，外部灰色半透明容器不会自动调整大小，导致容器尺寸与实际卡片尺寸不匹配。

**解决方案：**
- 添加专门的容器更新方法 `updateContainerForCard()`，在卡片状态变化时触发容器尺寸重新计算
- 在收起/展开功能中调用容器更新逻辑，确保容器尺寸与卡片实际尺寸同步
- 支持两种场景：卡片作为容器头部和卡片作为容器成员的情况

**修改文件：**
- `js/connectionManager.js` - 添加 `updateContainerForCard()` 方法
- `js/markdownHandler.js` - 在收起/展开时调用容器更新

**核心功能：**
```javascript
// 新增容器更新方法
updateContainerForCard(cardElement) {
    // 检查卡片是否是容器头部
    const containerData = this.groupContainers.get(cardId);
    if (containerData) {
        const currentChain = this.getFullChainFrom(cardElement);
        this.createOrUpdateGroupContainer(cardElement, currentChain);
    }

    // 检查卡片是否是容器成员
    for (const [headCardId, data] of this.groupContainers.entries()) {
        if (data.childCardIds.has(cardId)) {
            // 更新对应的容器
        }
    }
}

// 在收起/展开时调用
setTimeout(() => {
    window.connectionManager.updateConnections();
    window.connectionManager.updateContainerForCard(card);
}, 100);
```

**修复场景：**
- **先收起再组合**：容器根据收起状态创建，展开时自动调整
- **先组合再收起**：容器根据展开状态创建，收起时自动调整
- **混合操作**：支持多次收起/展开操作的容器尺寸同步

**技术要点：**
- 使用 `offsetWidth/offsetHeight` 获取卡片实际尺寸
- 延迟执行确保CSS动画完成后再计算尺寸
- 同时更新连接线位置和容器尺寸，保持视觉一致性

**问题修复：** 初始实现中只有末尾卡片能正确触发容器更新，头卡片和中间卡片无效。

**根因分析：**
- 原始逻辑依赖 `groupContainers` 映射和 `childCardIds` 集合，但这些数据结构维护不准确
- 头卡片：只有当 `groupContainers.get(cardId)` 存在时才更新，但映射可能不完整
- 中间卡片：依赖 `childCardIds.has(cardId)` 查找，但集合维护有问题

**修复方案：**
- 重写 `updateContainerForCard()` 方法，使用更可靠的链式连接检测
- 新增 `findChainHead()` 方法，通过追溯链式连接找到真正的头部卡片
- 简化逻辑：检查卡片是否有链式连接 → 找到链头 → 更新整个链的容器

**修复后效果：**
- ✅ 头卡片收起/展开：正确触发容器调整
- ✅ 中间卡片收起/展开：正确触发容器调整
- ✅ 末尾卡片收起/展开：继续正常工作
- ✅ 所有位置的卡片都能正确更新容器尺寸

**进一步优化：** 添加强制重排和详细调试信息

**优化内容：**
- 在容器尺寸计算前强制重排，确保获取最新的卡片尺寸
- 添加详细的调试日志，便于排查容器更新问题
- 优化尺寸计算逻辑，确保准确反映卡片状态变化

```javascript
// 强制重排确保获取最新尺寸
childCardElements.forEach(card => {
    card.offsetHeight; // 强制重排
});

// 详细的调试信息
console.log(`Card ${cardEl.dataset.cardId}: position(${cardLeft}, ${cardTop}), size(${cardEl.offsetWidth}x${cardEl.offsetHeight}), collapsed: ${cardEl.classList.contains('collapsed')}`);
```

## 技术要点

### 回收站架构设计
- **数据结构：** 使用Map存储删除的卡片数据，支持快速查找和恢复
- **ID管理：** 保持原始ID不变，确保恢复后的连接关系正确
- **事件集成：** 与现有卡片管理器无缝集成，支持双向操作

### Markdown渲染安全性
- **XSS防护：** 自动清理危险HTML标签和事件属性
- **语法检测：** 智能识别Markdown语法，避免不必要的渲染
- **性能优化：** 只对包含Markdown语法的文本进行处理

### 滚轮预览交互
- **事件管理：** 正确处理事件冒泡，避免影响页面滚动
- **内存管理：** 自动清理事件监听器，防止内存泄漏
- **用户体验：** 平滑滚动和自动重置，提供直观的预览体验

## 测试验证

### 回收站功能测试
- [x] 提示词卡片删除和恢复
- [x] 文本卡片删除和恢复
- [x] ID保持一致性
- [x] 连接关系保持
- [x] 滚轮预览功能

### Markdown渲染测试
- [x] 粗体文本：`**文本**` → **文本**
- [x] 斜体文本：`*文本*` → *文本*
- [x] 行内代码：`` `代码` `` → `代码`
- [x] 删除恢复后格式保持
- [x] 编辑后重新渲染

### UI一致性测试
- [x] 按钮样式统一
- [x] 左边框效果一致
- [x] 空状态显示正常
- [x] 布局无重叠问题

## 后续优化建议

1. **拖拽动画效果：** 可以考虑添加平滑的拖拽动画过渡
2. **键盘快捷键：** 支持键盘快捷键进行卡片操作
3. **批量操作：** 支持多选卡片的批量删除、移动等操作
4. **撤销功能：** 添加操作撤销功能，提升用户容错性
5. **回收站容量管理：** 添加回收站容量限制和自动清理机制
6. **Markdown扩展：** 支持更多Markdown语法，如表格、图片等

## 文件变更清单

### 2025年7月2日
- `js/promptCard.js` - 拖拽逻辑和排序算法优化
- `styles/components/cards.css` - 样式优化
- `script.js` - 选中反馈文本修改

### 2025年7月3日
- `js/recycleBin.js` - 新增回收站管理器
- `styles/components/recycle-bin.css` - 新增回收站样式
- `js/markdownRenderer.js` - 新增Markdown渲染器
- `styles/components/markdown.css` - 新增Markdown样式
- `index.html` - 添加库引用和容器
- `js/markdownHandler.js` - 集成回收站和Markdown功能
- `js/promptCard.js` - 集成回收站功能

### 2025年7月7日
- `script.js` - 整合操作记录导出功能，支持删除和恢复记录
- `index.html` - 更新按钮文本为"导出操作记录"，隐藏冗余的"导出编辑记录"按钮
- `js/markdownHandler.js` - 添加文本卡片恢复操作记录，修复文本卡片删除记录缺失问题，实现收起展开功能，修复收起展开逻辑错误，集成容器自动调整
- `styles/components/cards.css` - 添加文本卡片收起展开按钮样式和状态样式，修正CSS注释
- `js/recycleBin.js` - 支持文本卡片收起状态的保存和恢复
- `js/connectionManager.js` - 添加容器自动调整方法，修复链式连接容器尺寸同步问题

---

**修改时间：** 2025年7月2日 - 2025年7月7日
**修改人员：** Augment Agent
**版本：** v2.9

