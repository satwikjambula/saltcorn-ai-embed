const { ai_embed } = require("./actions");

module.exports = {
  sc_plugin_api_version: 1,
  plugin_name: "saltcorn-ai-embed",

  configuration_workflow: () => ({
    steps: [
      {
        name: "OpenAI settings",
        form: async () => ({
          fields: [
            {
              name: "openai_api_key",
              label: "OpenAI API key",
              sublabel:
                "Required for generating embeddings. Get one at platform.openai.com.",
              type: "String",
              required: true,
              input_type: "password",
            },
            {
              name: "embedding_model",
              label: "Embedding model",
              sublabel:
                "text-embedding-3-small is fast and cheap. text-embedding-3-large is more accurate.",
              type: "String",
              required: false,
              attributes: {
                options: [
                  "text-embedding-3-small",
                  "text-embedding-3-large",
                  "text-embedding-ada-002",
                ],
              },
            },
          ],
        }),
      },
    ],
  }),

  actions: { ai_embed },
  viewtemplates: [require("./semantic-search")],
};
