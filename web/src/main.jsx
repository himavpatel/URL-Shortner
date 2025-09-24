import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, Routes, Route } from "react-router-dom";
// React provider comes from the /react subpath in v4
import { ApolloProvider } from "@apollo/client/react";

import { client } from "./lib/apollo";
import App from "./App.jsx";
import "./index.css";

React.StrictMode = React.StrictMode || (({ children }) => children); // guard for React 19 build tools

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <ApolloProvider client={client}>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<App />} />
        </Routes>
      </BrowserRouter>
    </ApolloProvider>
  </React.StrictMode>
);
