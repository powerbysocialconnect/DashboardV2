/**
 * Registers every sample word of the Portfolio theme with the platform's live-words audit.
 * Each rule keeps the word as it is: the theme swaps its sample words for neutral ones itself,
 * in ./content.ts, because the right replacement depends on the store (its name, its email).
 * Regenerate when a text default in ./definition.ts changes.
 */
export const PORTFOLIO_LIVE_RULES: Record<string, Record<string, Record<string, string>>> = {
  "header": {
    "brandName": {
      "nina calder": "NINA CALDER"
    },
    "tagline": {
      "independent designer": "Independent designer"
    },
    "ctaLabel": {
      "start a project": "Start a project"
    },
    "navHome": {
      "home": "Home"
    },
    "navAbout": {
      "about": "About"
    },
    "navServices": {
      "services": "Services"
    },
    "navWork": {
      "work": "Work"
    },
    "navContact": {
      "contact": "Contact"
    },
    "navBlog": {
      "blog": "Blog"
    },
    "navBook": {
      "book": "Book"
    }
  },
  "hero": {
    "eyebrow": {
      "portfolio / leeds, uk": "Portfolio / Leeds, UK"
    },
    "firstName": {
      "nina": "NINA"
    },
    "lastName": {
      "calder": "CALDER"
    },
    "intro": {
      "visual identities, packaging and digital design for people building something with a point of view.": "Visual identities, packaging and digital design for people building something with a point of view."
    },
    "buttonLabel": {
      "explore my work": "Explore my work"
    },
    "photoAlt": {
      "portrait of nina calder": "Portrait of Nina Calder"
    },
    "availability": {
      "available for new projects": "Available for new projects"
    },
    "role1": {
      "independent": "Independent"
    },
    "role2": {
      "brand designer.": "brand designer."
    },
    "basedIn": {
      "based in leeds.": "Based in Leeds."
    },
    "reach": {
      "working with brands across the uk.": "Working with brands across the UK."
    },
    "tags": {
      "identity / packaging / digital": "Identity / Packaging / Digital"
    }
  },
  "clients": {
    "label": {
      "selected clients": "Selected clients"
    }
  },
  "about_intro": {
    "eyebrow": {
      "about": "About"
    },
    "title": {
      "good design starts": "Good design starts"
    },
    "titleAccent": {
      "with a point.": "with a point."
    },
    "text": {
      "i’m nina, an independent designer. i turn a clear idea into a visual identity that makes sense on a shelf, on a screen and everywhere in between.": "I’m Nina, an independent designer. I turn a clear idea into a visual identity that makes sense on a shelf, on a screen and everywhere in between."
    },
    "buttonLabel": {
      "work with me": "Work with me"
    },
    "photoAlt": {
      "nina at her desk": "Nina at her desk"
    }
  },
  "selected_work": {
    "eyebrow": {
      "selected work": "Selected work"
    },
    "title": {
      "work in the wild.": "Work in the wild."
    },
    "buttonLabel": {
      "see all work": "See all work"
    }
  },
  "services": {
    "eyebrow": {
      "services": "Services"
    },
    "title": {
      "ways to work together.": "Ways to work together."
    }
  },
  "band": {
    "eyebrow": {
      "point of view": "Point of view"
    },
    "title": {
      "make the idea": "Make the idea"
    },
    "titleAccent": {
      "impossible to miss.": "impossible to miss."
    },
    "photoAlt": {
      "desk with paper cut-outs": "Desk with paper cut-outs"
    }
  },
  "reviews": {
    "eyebrow": {
      "reviews": "Reviews"
    },
    "title": {
      "kind words.": "Kind words."
    }
  },
  "latest_posts": {
    "eyebrow": {
      "from the blog": "From the blog"
    },
    "title": {
      "latest posts": "Latest posts"
    },
    "intro": {
      "news, ideas and updates from us.": "News, ideas and updates from us."
    },
    "buttonLabel": {
      "view all posts": "View all posts"
    }
  },
  "cta": {
    "eyebrow": {
      "contact": "Contact"
    },
    "title": {
      "let’s make": "Let’s make"
    },
    "titleAccent": {
      "something good.": "something good."
    },
    "buttonLabel": {
      "start a project": "Start a project"
    }
  },
  "about_page": {
    "eyebrow": {
      "about": "About"
    },
    "title": {
      "hi, i’m nina.": "Hi, I’m Nina."
    },
    "titleAccent": {
      "here’s my story.": "Here’s my story."
    },
    "intro": {
      "i’m a designer in leeds working across brand identity, packaging and digital design.": "I’m a designer in Leeds working across brand identity, packaging and digital design."
    },
    "photoAlt": {
      "nina reviewing printed layouts": "Nina reviewing printed layouts"
    },
    "storyLabel": {
      "my story": "My story"
    },
    "storyTitle": {
      "ideas made": "Ideas made"
    },
    "storyAccent": {
      "visible.": "visible."
    },
    "story1": {
      "i started out making posters for local music nights. seeing them move from a sketchbook to the street made me want to build things people could live with, use and remember.": "I started out making posters for local music nights. Seeing them move from a sketchbook to the street made me want to build things people could live with, use and remember."
    },
    "story2": {
      "these days i work with small teams that want a clearer visual direction. we find one idea worth keeping, then build a system around it.": "These days I work with small teams that want a clearer visual direction. We find one idea worth keeping, then build a system around it."
    }
  },
  "skills": {
    "eyebrow": {
      "skills": "Skills"
    },
    "title": {
      "what i bring.": "What I bring."
    }
  },
  "experience": {
    "eyebrow": {
      "experience": "Experience"
    },
    "title": {
      "my path so far.": "My path so far."
    }
  },
  "services_page": {
    "eyebrow": {
      "services": "Services"
    },
    "title": {
      "design with": "Design with"
    },
    "titleAccent": {
      "a clear direction.": "a clear direction."
    },
    "intro": {
      "pick a single project or bring me in to connect the brand, the packaging and the website.": "Pick a single project or bring me in to connect the brand, the packaging and the website."
    }
  },
  "process": {
    "eyebrow": {
      "process": "Process"
    },
    "title": {
      "how we work.": "How we work."
    }
  },
  "faq": {
    "eyebrow": {
      "questions": "Questions"
    },
    "title": {
      "before we start.": "Before we start."
    }
  },
  "work_page": {
    "eyebrow": {
      "work": "Work"
    },
    "title": {
      "selected work.": "Selected work."
    },
    "intro": {
      "a closer look at the brands, packaging and campaigns i’ve designed.": "A closer look at the brands, packaging and campaigns I’ve designed."
    },
    "filterAll": {
      "all work": "All work"
    },
    "emptyText": {
      "projects are on their way.": "Projects are on their way."
    },
    "closeLabel": {
      "close": "Close"
    },
    "previousLabel": {
      "previous picture": "Previous picture"
    },
    "nextLabel": {
      "next picture": "Next picture"
    }
  },
  "project_page": {
    "eyebrow": {
      "work": "Work"
    },
    "sectionLabel": {
      "the project": "The project"
    },
    "galleryLabel": {
      "gallery": "Gallery"
    },
    "galleryTitle": {
      "the details.": "The details."
    },
    "nextLabel": {
      "next project": "Next project"
    },
    "nextButton": {
      "view project": "View project"
    }
  },
  "contact_page": {
    "eyebrow": {
      "contact": "Contact"
    },
    "title": {
      "let’s talk.": "Let’s talk."
    },
    "titleAccent": {
      "tell me what’s next.": "Tell me what’s next."
    },
    "intro": {
      "tell me a little about your business, what you need and when you’d like to get started.": "Tell me a little about your business, what you need and when you’d like to get started."
    },
    "emailLabel": {
      "email": "Email"
    },
    "email": {
      "hello@ninacalder.example": "hello@ninacalder.example"
    },
    "phoneLabel": {
      "phone": "Phone"
    },
    "phone": {
      "0113 496 0184": "0113 496 0184"
    },
    "locationLabel": {
      "location": "Location"
    },
    "location": {
      "leeds, united kingdom": "Leeds, United Kingdom"
    },
    "photoAlt": {
      "design desk": "Design desk"
    },
    "formTitle": {
      "project enquiry": "Project enquiry"
    },
    "nameLabel": {
      "your name": "Your name"
    },
    "emailFieldLabel": {
      "email address": "Email address"
    },
    "needLabel": {
      "what do you need?": "What do you need?"
    },
    "needPlaceholder": {
      "choose an option": "Choose an option"
    },
    "messageLabel": {
      "tell me about your project": "Tell me about your project"
    },
    "buttonLabel": {
      "send enquiry": "Send enquiry"
    },
    "successText": {
      "thank you. your message has been sent.": "Thank you. Your message has been sent."
    }
  },
  "footer": {
    "line": {
      "independent designer · leeds, uk": "Independent designer · Leeds, UK"
    }
  }
};
