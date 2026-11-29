// Бренд-оговорка SPEC 3.3: плашка концепт-прототипа во всех зонах. Логотип ВТБ не используется.
export function ConceptBadge() {
  return (
    <div
      role="note"
      data-testid="concept-badge"
      style={{
        padding: "4px 16px",
        textAlign: "center",
        fontSize: 11,
        lineHeight: "16px",
        color: "var(--color-text-secondary)",
        background: "var(--color-surface)",
        borderBottom: "1px solid var(--color-border)",
      }}
    >
      Концепт-прототип · Академия финтеха · синтетические данные
    </div>
  );
}
