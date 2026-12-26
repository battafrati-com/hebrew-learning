# Глаголы иврита на слух

## Сервер
Render: веб-сервис из папки `server`. Нужны переменные `MONGODB_URI` (MongoDB Atlas) и `JWT_SECRET`.

## Приложение (Codespaces)
    npx create-expo-app@latest app --template blank
    cp mobile/App.js app/App.js
    cd app
    npx expo install expo-speech
    EXPO_PUBLIC_API_URL=https://ВАШ-СЕРВИС.onrender.com npx expo start --tunnel
