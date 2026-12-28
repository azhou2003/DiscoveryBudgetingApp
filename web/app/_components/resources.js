import { ArrowUpRight } from "lucide-react";

const resources = [
  {
    publisher: "The Money Guy Show",
    title: "Financial Order of Operations (FOO)",
    description:
      "Nine steps for deciding what to do with your next dollar, from covering insurance deductibles to investing and paying off debt.",
    href: "https://moneyguy.com/guide/foo/",
    linkText: "Read the FOO guide",
    videoId: "6z_F8C2C8tk",
    videoTitle: "What Is The Financial Order of Operations?",
  },
  {
    publisher: "Ramsey Solutions",
    title: "The 7 Baby Steps",
    description:
      "Dave Ramsey’s plan for building an emergency fund, paying off debt with the debt snowball, and building wealth.",
    href: "https://www.ramseysolutions.com/dave-ramsey-7-baby-steps",
    linkText: "Read the Baby Steps",
    videoId: "OO25TrVo_dU",
    videoTitle: "The 7 Baby Steps Explained",
  },
  {
    publisher: "FI Calc",
    title: "Retirement Calculator",
    description:
      "Test how long your savings could last using historical market returns. Compare withdrawal strategies, spending, and other income.",
    href: "https://ficalc.app/",
    linkText: "Open FI Calc",
    videoId: "WmOEWG4t_rk",
    videoTitle: "FI Calc walkthrough with its developer",
  },
];

export default function Resources() {
  return (
    <>
      <p className="resource-intro">
        Explore two approaches to saving, investing, and paying off debt, then
        try a calculator to see how your retirement savings might hold up.
      </p>
      <div className="resource-grid">
        {resources.map((resource) => (
          <article className="panel resource-card" key={resource.href}>
            <div className="resource-copy">
              <p className="eyebrow">{resource.publisher}</p>
              <h2>{resource.title}</h2>
              <p>{resource.description}</p>
              <a
                className="inline resource-link"
                href={resource.href}
                target="_blank"
                rel="noopener noreferrer"
              >
                {resource.linkText}
                <ArrowUpRight aria-hidden="true" />
              </a>
            </div>
            <div className="resource-video">
              <iframe
                src={`https://www.youtube-nocookie.com/embed/${resource.videoId}`}
                title={resource.videoTitle}
                loading="lazy"
                referrerPolicy="strict-origin-when-cross-origin"
                allow="encrypted-media; picture-in-picture"
                allowFullScreen
              />
              <a
                href={`https://www.youtube.com/watch?v=${resource.videoId}`}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Watch on YouTube: ${resource.videoTitle}`}
              >
                Watch on YouTube
              </a>
            </div>
          </article>
        ))}
      </div>
    </>
  );
}
