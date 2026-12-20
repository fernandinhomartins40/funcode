# Landing do Fun Code: só arquivos prontos, servidos pelo nginx. Contexto: apps/site
FROM nginx:1.28-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY publico /usr/share/nginx/html
EXPOSE 80
