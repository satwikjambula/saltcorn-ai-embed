const { embed, getPluginCfg } = require("./embed-util");

function fieldOptions(fields) {
  return fields.filter((f) => !f.primary_key).map((f) => f.name);
}

function textFieldOptions(fields) {
  return fields
    .filter(
      (f) =>
        !f.primary_key &&
        (f.type?.name === "String" || f.type?.name === "Text")
    )
    .map((f) => f.name);
}

// ─── ai_embed ─────────────────────────────────────────────────────────────────

const ai_embed = {
  name: "ai_embed",
  description:
    "Generate a vector embedding for a text field and store it as JSON in another field. " +
    "Use this to prepare rows for semantic search.",
  configFields: async ({ table }) => {
    const fields = table ? table.getFields() : [];
    return [
      {
        name: "source_field",
        label: "Source field",
        sublabel: "Text field to embed",
        type: "String",
        required: true,
        attributes: { options: textFieldOptions(fields) },
      },
      {
        name: "target_field",
        label: "Embedding field",
        sublabel:
          "Field where the vector will be stored as a JSON array. " +
          "Use a String field with a large max length, or a Text field.",
        type: "String",
        required: true,
        attributes: { options: fieldOptions(fields) },
      },
    ];
  },
  run: async ({ row, table, user, configuration: { source_field, target_field } }) => {
    if (!source_field || !target_field)
      return { error: "source_field and target_field are required" };

    const text = row?.[source_field];
    if (!text) return { notify: "Source field is empty — nothing to embed" };

    const cfg = getPluginCfg();
    const vector = await embed(text, cfg);
    const value = JSON.stringify(vector);

    if (row?.id) {
      await table.updateRow({ [target_field]: value }, row.id, user);
    }
    return { set_fields: { [target_field]: value } };
  },
};

module.exports = { ai_embed };
