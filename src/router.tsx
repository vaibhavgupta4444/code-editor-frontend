import { createBrowserRouter } from "react-router-dom";
import Layout from "./Layout";
import CodeEditor from "./components/CodeEditor";

const router = createBrowserRouter([
  {
    path: "/",
    element: <Layout></Layout>,
    children: [
      { index: true, element: <CodeEditor /> },
    ]
  }
]);

export default router;
