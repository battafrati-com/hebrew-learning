# Глаголы иврита на слух

## Render
Веб-сервис из папки `server`. При установке собирается веб-версия приложения из `server/client`.
Переменные: `MONGODB_URI`, `JWT_SECRET`.

## Приложение на телефоне (Codespaces)
    cd server/client
    npm install
    EXPO_PUBLIC_API_URL=https://hebrew-learning-api.onrender.com npx expo start --tunnel
