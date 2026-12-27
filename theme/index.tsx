import React from 'react';
import { Layout as BaseLayout, getCustomMDXComponent } from '@rspress/core/theme-original';
import { usePage } from '@rspress/core/runtime';
import { ArticleMenu } from '../components/ai/Assistant';

export * from '@rspress/core/theme-original';

const { h1: Title } = getCustomMDXComponent();
function ArticleTitle(props) {
  const { page } = usePage();
  return <div className="zf-article-title">
    <Title {...props} />
    <ArticleMenu key={page.routePath} route={page.routePath} title={page.title} />
  </div>;
}

export function Layout(props) {
  return <BaseLayout {...props} components={{ ...props.components, h1: ArticleTitle }} />;
}
