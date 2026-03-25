document.addEventListener('DOMContentLoaded', () => {
    // 恢复保存的卡片顺序
    const savedOrder = localStorage.getItem('promptCardsOrder');
    if (savedOrder) {
        const orderArray = JSON.parse(savedOrder);
        const container = document.querySelector('.prompt-cards-container');
        const cards = [...container.querySelectorAll('.prompt-card')];
        
        // 根据保存的顺序重新排列卡片
        orderArray.forEach(id => {
            const card = cards.find(c => c.dataset.id === id);
            if (card) {
                container.appendChild(card);
            }
        });
    }
});