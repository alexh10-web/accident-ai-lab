# Accident AI Desktop 1.1

Модель включена: assets/model.ubj и features.json (экспорт оригинальной XGBoost). Исходные pickle также сохранены, но не используются приложением.

## Получение установщиков через GitHub
Создайте отдельный репозиторий, загрузите всё содержимое этой папки, включая скрытую .github. В Actions выберите Build installers → Run workflow. После успешной сборки скачайте три артефакта, распакуйте их и распространяйте DMG / EXE. Сборка требует доступных GitHub hosted runners. Установщики не подписаны: macOS Gatekeeper и Windows SmartScreen могут предупреждать или блокировать запуск. Для публичного выпуска необходимы подпись и нотарификация macOS, подпись Windows.

## Локальная сборка (на целевой ОС)
Python 3.12 и Node 22 нужны только разработчику.
python -m pip install -r requirements.txt
python smoke_test.py
python -m PyInstaller --noconfirm --clean --onedir --name predict --collect-all xgboost --distpath backend-dist predict.py
npm install --ignore-scripts=false
npm run dist:mac (macOS) или npm run dist:win (Windows)

Результат в dist. Модель не переобучена, вероятность не калибрована; оценка класса Severity >=3 при произошедшем ДТП, не вероятность ДТП или травм. Сохранены исходные константы часа и региональной статистики.


## Accident AI Lab — Россия / CatBoost (веб)

Режим США сохранён без изменений. Режим Россия использует обученную модель CatBoost, one-hot кодирование и калибровку из Accident_AI_Russia.py. Это вероятность наличия погибших **при зарегистрированном ДТП**, не вероятность возникновения аварии. Модель экспериментальная.

Веса находятся на компьютере, где проводилось обучение. Экспорт выполняется в том же Python-окружении (не переобучает модель); требуется Node.js. Пример для macOS:

```bash
python export_russia.py "$HOME/Downloads/Accident-AI-Russia/russia/artifacts/accident_ai_russia.joblib" \\
  --data "$HOME/Downloads/Accident-AI-Russia/russia/data/data_traffic_accidents_126_parquet/data_traffic_accidents_126_accidents_v20261214.parquet"
python -m http.server 8000 --directory docs
```

Откройте http://localhost:8000 и выберите Россия. Экспорт проверяет совпадение прогнозов Python и JS на 128 искусственных комбинациях и до 512 реальных строках, если указан --data. Если проверка не пройдёт, JSON не будет создан. Файл docs/russia-model.json содержит деревья, параметры калибровки и словари категорий (не исходные записи ДТП). Публикуйте его только если имеете право распространять производную модель. Без этого файла российский режим покажет сообщение об отсутствии модели, а американский продолжит работать. Для публикации на GitHub Pages добавьте JSON в ветку и объедините её с main после проверки. GitHub ограничивает обычный файл 100 МБ; если экспорт превышает этот предел, не пытайтесь загружать его без изменения способа публикации.

Настольное Electron-приложение не изменено. 3D-сцена и прежние ползунки остаются в режиме США, поскольку российская модель использует другие признаки.
