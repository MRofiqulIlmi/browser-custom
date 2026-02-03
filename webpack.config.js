const path = require('path');
const CopyWebpackPlugin = require('copy-webpack-plugin');

module.exports = (env, argv) => {
  const isProduction = argv.mode === 'production';

  return {
    entry: {
      background: './src/background/index.js',
      content: './src/content/index.js',
      popup: './src/popup/index.js',
      options: './src/options/index.js'
    },
    
    output: {
      path: path.resolve(__dirname, 'dist'),
      filename: '[name].js',
      clean: true
    },

    module: {
      rules: [
        {
          test: /\.js$/,
          exclude: /node_modules/,
          use: {
            loader: 'babel-loader',
            options: {
              presets: ['@babel/preset-env']
            }
          }
        },
        {
          test: /\.css$/,
          use: ['style-loader', 'css-loader']
        },
        {
          test: /\.html$/,
          type: 'asset/resource',
          generator: {
            filename: '[name][ext]'
          }
        }
      ]
    },

    plugins: [
      new CopyWebpackPlugin({
        patterns: [
          { from: 'manifest.json', to: '.' },
          { from: 'src/popup/index.html', to: 'popup.html' },
          { from: 'src/popup/styles.css', to: 'popup.css' },
          { from: 'src/options/index.html', to: 'options.html' },
          { from: 'src/options/styles.css', to: 'options.css' },
          { from: 'icons', to: 'icons', noErrorOnMissing: true }
        ]
      })
    ],

    resolve: {
      extensions: ['.js', '.json'],
      alias: {
        '@': path.resolve(__dirname, 'src'),
        '@shared': path.resolve(__dirname, 'src/shared')
      }
    },

    devtool: isProduction ? false : 'source-map',

    watchOptions: {
      ignored: /node_modules/
    },

    optimization: {
      splitChunks: false, // Important for Chrome extensions
      minimize: isProduction
    },

    performance: {
      hints: isProduction ? 'warning' : false,
      maxEntrypointSize: 1024000, // 1MB
      maxAssetSize: 1024000
    }
  };
};