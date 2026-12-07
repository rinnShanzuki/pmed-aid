const { DataTypes, Model } = require('sequelize');
const sequelize = require('../config/db');

class Room extends Model {}

Room.init(
  {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    room_number: { type: DataTypes.STRING(50), allowNull: false, unique: true },
    room_type: {
      type: DataTypes.ENUM(
        'ward',
        'female_ward',
        'male_ward',
        'philhealth_ward',
        'pedia_ward',
        'isolation',
        'mangyan_ward',
        'semi_private',
        'private'
      ),
      allowNull: false,
      defaultValue: 'ward',
    },
    capacity: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
    is_flexible: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    max_age: { type: DataTypes.INTEGER, allowNull: true },
    description: { type: DataTypes.STRING(255), allowNull: true },
    is_occupied: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    price_per_day: { type: DataTypes.DECIMAL(10, 2), allowNull: false, defaultValue: 0.00 },
    is_active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  },
  {
    sequelize,
    modelName: 'Room',
    tableName: 'rooms',
    indexes: [{ fields: ['is_occupied'] }],
  }
);

module.exports = Room;
