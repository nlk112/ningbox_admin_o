"use client";

export default function ReceiptsSoon() {
  return (
    <div className="panel">
      <div className="panel-head">
        <div className="panel-title">
          Чеки и интеграция с WhatsApp
          <span className="badge-soon">СКОРО</span>
        </div>
      </div>
      <div className="panel-body" style={{ display: "flex", flexDirection: "column", gap: 10, maxWidth: 620 }}>
        <div style={{ fontSize: 14, fontWeight: 500 }}>Модуль приёма чеков готовится к подключению</div>
        <p className="soft">
          Здесь появится очередь входящих PDF и скриншотов оплат из рабочей группы WhatsApp с визуальным предпросмотром прямо на странице, склейкой текстовых подписей и подтверждением оплаты сразу на одного или нескольких клиентов с автосбросом трафика.
        </p>
        <div className="row" style={{ marginTop: 4 }}>
          <span className="tag">PDF + PNG превью</span>
          <span className="tag">Мультивыбор клиентов</span>
          <span className="tag">Продление + сброс трафика</span>
        </div>
      </div>
    </div>
  );
}
