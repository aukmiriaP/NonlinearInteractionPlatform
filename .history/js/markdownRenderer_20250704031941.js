/**
 * Markdown渲染工具
 * 用于将Markdown文本转换为HTML并安全地显示在文本卡片中
 */

export class MarkdownRenderer {
    constructor() {
        // 配置marked选项
        if (typeof marked !== 'undefined') {
            marked.setOptions({
                breaks: true,        // 支持换行
                gfm: true,          // 支持GitHub风格的Markdown
                sanitize: false,    // 不过度清理HTML（我们会自己处理安全性）
                smartLists: true,   // 智能列表
                smartypants: true   // 智能标点符号
            });
        }
    }

    /**
     * 将Markdown文本渲染为HTML
     * @param {string} markdownText - 要渲染的Markdown文本
     * @returns {string} 渲染后的HTML字符串
     */
    renderToHtml(markdownText) {
        if (!markdownText || typeof markdownText !== 'string') {
            return '';
        }

        // 检查marked是否可用
        if (typeof marked === 'undefined') {
            console.warn('[MarkdownRenderer] marked.js not loaded, returning plain text');
            return this.escapeHtml(markdownText);
        }

        try {
            // 使用marked渲染Markdown
            let html = marked.parse(markdownText);
            
            // 清理和优化HTML
            html = this.cleanHtml(html);
            
            return html;
        } catch (error) {
            console.error('[MarkdownRenderer] Error rendering markdown:', error);
            return this.escapeHtml(markdownText);
        }
    }

    /**
     * 清理HTML，移除不安全的标签和属性
     * @param {string} html - 要清理的HTML
     * @returns {string} 清理后的HTML
     */
    cleanHtml(html) {
        // 移除script标签
        html = html.replace(/<script[^>]*>.*?<\/script>/gi, '');
        
        // 移除on*事件属性
        html = html.replace(/\s*on\w+\s*=\s*["'][^"']*["']/gi, '');
        
        // 移除javascript:链接
        html = html.replace(/href\s*=\s*["']javascript:[^"']*["']/gi, '');
        
        // 移除外层的p标签（如果整个内容被包在一个p标签中）
        html = html.replace(/^<p>(.*)<\/p>$/s, '$1');
        
        return html;
    }

    /**
     * HTML转义函数
     * @param {string} text - 要转义的文本
     * @returns {string} 转义后的文本
     */
    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    /**
     * 检查文本是否包含Markdown语法
     * @param {string} text - 要检查的文本
     * @returns {boolean} 是否包含Markdown语法
     */
    hasMarkdownSyntax(text) {
        if (!text || typeof text !== 'string') {
            return false;
        }

        // 检查常见的Markdown语法
        const markdownPatterns = [
            /\*\*.*?\*\*/,          // 粗体 **text**
            /\*.*?\*/,              // 斜体 *text*
            /`.*?`/,                // 行内代码 `code`
            /^#{1,6}\s/m,           // 标题 # ## ###
            /^\s*[-*+]\s/m,         // 无序列表
            /^\s*\d+\.\s/m,         // 有序列表
            /\[.*?\]\(.*?\)/,       // 链接 [text](url)
            /!\[.*?\]\(.*?\)/,      // 图片 ![alt](url)
            /^>\s/m,                // 引用 > text
            /```[\s\S]*?```/,       // 代码块
            /~~.*?~~/,              // 删除线 ~~text~~
        ];

        return markdownPatterns.some(pattern => pattern.test(text));
    }

    /**
     * 为文本卡片渲染内容
     * @param {string} text - 原始文本
     * @param {HTMLElement} contentElement - 内容容器元素
     */
    renderToTextCard(text, contentElement) {
        if (!contentElement) {
            console.error('[MarkdownRenderer] Content element is required');
            return;
        }

        // 检查是否包含Markdown语法
        if (this.hasMarkdownSyntax(text)) {
            // 渲染为HTML
            const html = this.renderToHtml(text);
            contentElement.innerHTML = html;
            
            // 添加Markdown样式类
            contentElement.classList.add('markdown-content');
        } else {
            // 纯文本显示
            contentElement.textContent = text;
            contentElement.classList.remove('markdown-content');
        }
    }
}

// 创建全局实例
export const markdownRenderer = new MarkdownRenderer();

// 也将实例挂载到window对象上，方便其他模块使用
if (typeof window !== 'undefined') {
    window.markdownRenderer = markdownRenderer;
}
