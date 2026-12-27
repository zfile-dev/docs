import React from 'react';
import { TaskButton } from './Assistant';
import { installTask } from './tasks';

export default function InstallTask(props) {
  return <TaskButton label={props.update ? '交给 AI 升级' : '交给 AI 安装'}
    makeText={origin => installTask(origin, props)} />;
}
