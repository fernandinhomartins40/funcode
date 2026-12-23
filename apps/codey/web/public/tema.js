// Antes da primeira pintura, para não piscar. Em arquivo próprio: a política de segurança da página não aceita script solto.
if (localStorage.getItem("tema") === "light") document.documentElement.dataset.theme = "light";
