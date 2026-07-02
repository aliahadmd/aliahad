-- Custom SQL migration file, put your code below! --

-- Seed the About page from the owner's resume; everything below is editable
-- afterwards at /admin/about.
UPDATE settings SET about = 'I''m Ahad — a software engineer from Bangladesh, currently based in Chongqing, China, where I''m pursuing a master''s degree in Mechanical Engineering at Chongqing University.

For almost three years I worked as a software engineer at Popstick (remote), designing, building, and shipping full-stack web and mobile applications end to end — AI integrations, cloud-native services, and everything in between. I delivered projects with Python (Django, FastAPI), TypeScript (React, Vue, Node.js), and Flutter, packaged them with Docker and Kubernetes, and ran them on AWS, GCP, and Azure. Along the way I built AI/ML features like object detection, recommendation engines, and NLP pipelines with PyTorch, and architected microservice systems backed by PostgreSQL, MySQL, MongoDB, and Redis.

Before that, I earned my bachelor''s in Computer Science and Technology at Yunnan University, where I also spent a year and a half as a teaching assistant for Computer Organization and Architecture — supervising lab sessions, supporting lectures, and helping students turn confusing diagrams into working mental models.

I like building useful things: a portfolio-and-risk system inspired by BlackRock''s Aladdin, computer-vision pipelines that track objects in underwater footage, smart agricultural machinery for a China–Bangladesh innovation initiative, and this website itself — React Router, Hono, and Cloudflare Workers, fully managed from its own little admin dashboard.

If you''d like to talk, email me at [ali@aliahad.com](mailto:ali@aliahad.com) or find me on [GitHub](https://github.com/aliahadmd) and [LinkedIn](https://www.linkedin.com/in/aliahadmd/).'
WHERE id = 1 AND about = '';
--> statement-breakpoint
INSERT INTO about_entries (section, title, subtitle, url, period, sort_order) VALUES
('work', 'Popstick', 'Software Engineer (Remote)', NULL, 'Nov 2022 – Jul 2025', 0),
('work', 'Yunnan University', 'Teaching Assistant', NULL, 'Aug 2020 – Jan 2022', 1),
('education', 'Chongqing University', 'MEng, Mechanical Engineering', NULL, '2025 – 2028 (expected)', 0),
('education', 'Yunnan University', 'BEng, Computer Science & Technology', NULL, '2018 – 2022', 1),
('skills', 'Languages', 'Python, TypeScript, C/C++, Go, C#, PHP, Java, SQL, MATLAB', NULL, NULL, 0),
('skills', 'Frameworks', 'Django, FastAPI, Flask, React, Vue, Express, PyTorch, Pandas, NumPy', NULL, NULL, 1),
('skills', 'Tools', 'Docker, Kubernetes, Nginx, Redis, PostgreSQL, MySQL, MongoDB, Apache Spark', NULL, NULL, 2),
('skills', 'Other', 'Git, Linux administration, microservices, CI/CD, Agile, computer networking', NULL, NULL, 3),
('awards', 'TAETEA International Student Scholarship ×2', 'Yunnan Taetea Industry Group', NULL, '2021 · 2022', 0),
('awards', 'National E-commerce Innovation Competition, third award', 'Yunnan University', NULL, 'Jul 2021', 1),
('awards', '"Junfa Cup" Internet+ Innovation Competition award', 'Yunnan Province', NULL, 'Nov 2021', 2),
('awards', 'China–Bangladesh Express e-commerce system', 'Yunnan University', NULL, 'May 2022', 3),
('awards', 'Teaching Assistant Certificate', 'Yunnan University', NULL, 'Mar 2022', 4),
('languages', 'English', 'Advanced', NULL, NULL, 0),
('languages', 'Bangla', 'Advanced', NULL, NULL, 1),
('languages', 'Chinese', 'Intermediate', NULL, NULL, 2);
--> statement-breakpoint
INSERT INTO projects (name, tagline, url, sort_order) VALUES
('Atlas', 'Portfolio & risk management system with AI-powered insights', NULL, 100),
('Target Object Motion Analysis', 'Computer vision pipeline for underwater motion tracking', NULL, 101),
('Smart Agricultural Equipment', 'IoT-driven machinery for crop monitoring and automation', NULL, 102),
('Large Campus Network Design', 'Campus-scale network with OSPF, VLANs and secure routing', NULL, 103);
