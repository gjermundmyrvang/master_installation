export type PromptTask = {
  label: string;
  subjects: string[];
};

export const tasks: PromptTask[] = [
  {
    label: "Generate an image of",
    subjects: [
      "a cat reading in a library",
      "a dog wearing a raincoat",
      "an astronaut walking through a forest",
      "a futuristic city floating above the ocean",
    ],
  },
  {
    label: "Draft an email about",
    subjects: [
      "setting up a meeting next week to discuss a project",
      "following up after a job interview",
      "requesting feedback on a report",
      "thanking a colleague for their help",
    ],
  },
  {
    label: "What are some ideas for",
    subjects: [
      "a healthy weekday dinner",
      "a team-building activity",
      "a student project about climate change",
      "making a small apartment feel more spacious",
    ],
  },
];
