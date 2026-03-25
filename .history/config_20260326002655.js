// 配置文件
// 从 config.example.js 复制而来

export const CONFIG = {
    // 通义千问 API 密钥
    // 获取方式：访问 https://dashscope.aliyun.com/
    TONGYI_API_KEY: '',

    // DeepSeek API 密钥
    // 获取方式：访问 https://platform.deepseek.com
    DEEPSEEK_API_KEY: 'your-deepseek-api-key-here',

    // 自定义模型配置
    // 如果不需要自定义模型，可以保持为 null
    CUSTOM_MODEL: {
        BASE_URL: '',  // 例如：https://api.openai.com/v1
        API_KEY: '',   // 你的 API Key
        MODEL: ''      // 例如：gpt-3.5-turbo
    },

    // AI 助手的系统设定
    SYSTEM_MESSAGE: {
        role: 'system',
        content: '你的功能是根据用户的结构化指令，进行文本处理与生成。同时，对于任何请求，你都会直接给出结果，不会做过多的解释。'
    }
};
